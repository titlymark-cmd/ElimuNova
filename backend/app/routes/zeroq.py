import hashlib
import secrets
from datetime import date, datetime, timedelta

from flask import Blueprint, g, request
from sqlalchemy import or_

from ..extensions import db
from ..models import (Student, StudentApplication, ZeroQPass, ZeroQScan, ZeroQStaff, ZeroQReportingSlot,\n                      ZeroQPlacement, ZeroQDocumentReview, ApplicationDocument, AuditLog)
from ..utils.responses import err, ok
from ..utils.security import ADMIN_ROLES, audit, roles_required
from ..utils.validation import paginate, normalize_phone

bp = Blueprint("zeroq", __name__, url_prefix="/api/zeroq")
PASS_LIFETIME_DAYS = 30


def _digest(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def _application_for_student():
    return StudentApplication.query.filter_by(
        applicant_user_id=g.user.id, school_id=g.user.school_id
    ).first()


def _record_scan(fingerprint, outcome, admission_pass=None):
    local_pass = admission_pass if admission_pass and admission_pass.school_id == g.user.school_id else None
    db.session.add(ZeroQScan(
        school_id=g.user.school_id,
        pass_id=local_pass.id if local_pass else None,
        scanned_by=g.user.id,
        token_fingerprint=fingerprint,
        outcome=outcome,
    ))
    audit("zeroq.scan", "admission_pass", local_pass.id if local_pass else None,
          {"outcome": outcome, "token_fingerprint": fingerprint})
    db.session.commit()


@bp.get("/my")
@roles_required("student")
def my_pass():
    application = _application_for_student()
    if not application or not application.student_id:
        return ok({"eligible": False, "pass": None})
    current = ZeroQPass.query.filter_by(
        school_id=g.user.school_id, application_id=application.id
    ).order_by(ZeroQPass.created_at.desc()).first()
    return ok({"eligible": application.status == "enrolled",
               "pass": current.to_dict() if current else None})


@bp.post("/my/pass")
@roles_required("student")
def issue_pass():
    application = _application_for_student()
    if not application or not application.student_id or application.status != "enrolled":
        return err("A ZeroQ pass is available after your admission is approved", 409)
    previous = ZeroQPass.query.filter_by(
        school_id=g.user.school_id, application_id=application.id, revoked_at=None
    ).all()
    if any(item.used_at for item in previous):
        return err("A scanned pass cannot be replaced; contact your school", 409)

    expected_on = date.today()
    supplied_date = (request.get_json(silent=True) or {}).get("expected_on")
    if supplied_date:
        try:
            expected_on = date.fromisoformat(supplied_date)
        except (TypeError, ValueError):
            return err("Enter a valid expected arrival date", 422, {"expected_on": "Use YYYY-MM-DD"})
        if expected_on < date.today():
            return err("Expected arrival date cannot be in the past", 422,
                       {"expected_on": "Choose today or a future date"})

    for item in previous:
        item.revoked_at = datetime.utcnow()

    raw_token = secrets.token_urlsafe(32)
    token = f"ZEROQ1.{raw_token}"
    pass_record = ZeroQPass(
        school_id=g.user.school_id,
        application_id=application.id,
        student_id=application.student_id,
        reference=f"ZQ-{date.today().year}-{secrets.token_hex(4).upper()}",
        token_hash=_digest(token),
        expected_on=expected_on,
        expires_at=datetime.utcnow() + timedelta(days=PASS_LIFETIME_DAYS),
        issued_by=g.user.id,
    )
    db.session.add(pass_record)
    db.session.flush()
    audit("zeroq.pass.issued", "admission_pass", pass_record.id,
          {"reference": pass_record.reference, "expected_on": expected_on.isoformat()})
    db.session.commit()
    return ok({"pass": pass_record.to_dict(), "qr_value": token}, status=201,
              message="Your ZeroQ admission pass is ready")


@bp.post("/my/pass/revoke")
@roles_required("student")
def revoke_my_pass():
    application = _application_for_student()
    if not application:
        return err("No active ZeroQ pass was found", 404)
    current = ZeroQPass.query.filter_by(
        school_id=g.user.school_id, application_id=application.id, revoked_at=None
    ).order_by(ZeroQPass.created_at.desc()).first()
    if not current:
        return err("No active ZeroQ pass was found", 404)
    current.revoked_at = datetime.utcnow()
    audit("zeroq.pass.revoked", "admission_pass", current.id, {"reference": current.reference})
    db.session.commit()
    return ok(current.to_dict(), message="ZeroQ pass revoked")


@bp.get("/dashboard")
@roles_required(*ADMIN_ROLES)
def dashboard():
    school_id = g.user.school_id
    applications = StudentApplication.query.filter_by(school_id=school_id).filter(
        StudentApplication.status != "draft"
    ).all()
    passes = ZeroQPass.query.filter_by(school_id=school_id).order_by(ZeroQPass.created_at.desc()).all()
    today = date.today()
    scans_today = ZeroQScan.query.filter_by(school_id=school_id).filter(
        ZeroQScan.scanned_at >= datetime.combine(today, datetime.min.time())
    ).count()
    latest_by_application = {}
    for pass_record in passes:
        if pass_record.application_id not in latest_by_application:
            latest_by_application[pass_record.application_id] = pass_record
    latest = list(latest_by_application.values())
    return ok({
        "total_applicants": len(applications),
        "pending_admissions": sum(a.status in ("submitted", "under_review", "changes_required") for a in applications),
        "verified": sum(p.state() in ("ready", "checked_in") for p in latest),
        "rejected": sum(a.status == "rejected" for a in applications),
        "completed": sum(p.state() == "completed" for p in latest),
        "today_arrivals": sum(p.expected_on == today and p.state() not in ("revoked", "expired") for p in latest),
        "qr_scans_today": scans_today,
    })


@bp.get("/queue")
@roles_required(*ADMIN_ROLES)
def queue():
    term = (request.args.get("q") or "").strip()
    query = ZeroQPass.query.filter_by(school_id=g.user.school_id)
    requested_date = request.args.get("date")
    if requested_date:
        try:
            day = date.fromisoformat(requested_date)
        except ValueError:
            return err("Enter a valid queue date", 422, {"date": "Use YYYY-MM-DD"})
    else:
        day = date.today()
    query = query.filter(ZeroQPass.expected_on == day, ZeroQPass.revoked_at.is_(None),
                         ZeroQPass.expires_at > datetime.utcnow())
    if term:
        like = f"%{term}%"
        query = query.join(ZeroQPass.student).filter(or_(
            ZeroQPass.reference.like(like),
            Student.admission_number.like(like),
            Student.first_name.like(like),
            Student.last_name.like(like),
            Student.phone.like(like),
        ))
    items, meta = paginate(query.order_by(ZeroQPass.created_at.desc()))
    return ok([item.to_dict() for item in items], meta=meta)


@bp.post("/scan")
@roles_required(*ADMIN_ROLES, "gate_officer")
def scan():
    if g.user.role == "gate_officer" and not _staff_role("gate"):
        return err("ZeroQ gate access is required", 403)
    payload = request.get_json(silent=True) or {}
    value = payload.get("qr_value")
    if not isinstance(value, str) or len(value) > 128 or not value.startswith("ZEROQ1."):
        fingerprint = _digest(value[:128] if isinstance(value, str) else "")
        _record_scan(fingerprint, "invalid")
        return ok({"valid": False, "status": "invalid", "message": "This is not a valid ZeroQ admission pass."})

    fingerprint = _digest(value)
    admission_pass = ZeroQPass.query.filter_by(token_hash=fingerprint).first()
    if not admission_pass:
        _record_scan(fingerprint, "invalid")
        return ok({"valid": False, "status": "invalid", "message": "This QR code could not be validated."})
    if admission_pass.school_id != g.user.school_id:
        _record_scan(fingerprint, "wrong_institution", admission_pass)
        return ok({"valid": False, "status": "wrong_institution",
                   "message": "This pass belongs to a different institution."})
    if admission_pass.revoked_at:
        _record_scan(fingerprint, "revoked", admission_pass)
        return ok({"valid": False, "status": "revoked", "message": "This admission pass has been revoked."})
    if admission_pass.expires_at <= datetime.utcnow():
        _record_scan(fingerprint, "expired", admission_pass)
        return ok({"valid": False, "status": "expired", "message": "This admission pass has expired."})
    if admission_pass.used_at:
        outcome = "completed" if admission_pass.completed_at else "already_used"
        _record_scan(fingerprint, outcome, admission_pass)
        message = "Admission is already complete." if admission_pass.completed_at else "This pass has already been scanned."
        return ok({"valid": False, "status": outcome, "message": message})

    if admission_pass.application.status != "enrolled" or admission_pass.student.status != "active":
        _record_scan(fingerprint, "admission_status", admission_pass)
        return ok({"valid": False, "status": "admission_status",
                   "message": "This admission is not currently eligible for check-in."})

    scanned_at = datetime.utcnow()
    claimed = ZeroQPass.query.filter_by(
        id=admission_pass.id, school_id=g.user.school_id, used_at=None, revoked_at=None
    ).filter(ZeroQPass.expires_at > scanned_at).update(
        {ZeroQPass.used_at: scanned_at}, synchronize_session=False
    )
    if not claimed:
        db.session.expire(admission_pass)
        admission_pass = db.session.get(ZeroQPass, admission_pass.id)
        if admission_pass.revoked_at:
            outcome, message = "revoked", "This admission pass has been revoked."
        elif admission_pass.expires_at <= scanned_at:
            outcome, message = "expired", "This admission pass has expired."
        else:
            outcome, message = "already_used", "This pass has already been scanned."
        _record_scan(fingerprint, outcome, admission_pass)
        return ok({"valid": False, "status": outcome, "message": message})
    db.session.expire(admission_pass)
    admission_pass = db.session.get(ZeroQPass, admission_pass.id)
    _record_scan(fingerprint, "verified", admission_pass)
    student = admission_pass.student
    return ok({
        "valid": True,
        "status": "verified",
        "message": "Pass verified. Confirm the student before completing admission.",
        "pass": admission_pass.to_dict(),
        "student": {
            "full_name": student.full_name,
            "admission_number": student.admission_number,
            "class": student.school_class.name if student.school_class else None,
            "institution": g.user.school.name,
            "admission_status": admission_pass.application.status,
            "document_count": len(admission_pass.application.documents),
        },
    })


@bp.post("/<int:pass_id>/complete")
@roles_required(*ADMIN_ROLES)
def complete_admission(pass_id):
    admission_pass = ZeroQPass.query.filter_by(id=pass_id, school_id=g.user.school_id).first()
    if not admission_pass:
        return err("Admission pass not found", 404)
    if admission_pass.revoked_at or admission_pass.expires_at <= datetime.utcnow():
        return err("This admission pass is no longer valid", 409)
    if not admission_pass.used_at:
        return err("Scan and verify this admission pass before completing admission", 409)
    if admission_pass.completed_at:
        return err("Admission has already been completed", 409)
    admission_pass.completed_at = datetime.utcnow()
    audit("zeroq.admission.completed", "admission_pass", admission_pass.id,
          {"reference": admission_pass.reference})
    db.session.commit()
    return ok(admission_pass.to_dict(), message="Admission completed")


@bp.post("/<int:pass_id>/revoke")
@roles_required(*ADMIN_ROLES)
def revoke_pass(pass_id):
    admission_pass = ZeroQPass.query.filter_by(id=pass_id, school_id=g.user.school_id).first()
    if not admission_pass:
        return err("Admission pass not found", 404)
    if admission_pass.revoked_at:
        return err("Admission pass is already revoked", 409)
    admission_pass.revoked_at = datetime.utcnow()
    audit("zeroq.pass.revoked", "admission_pass", admission_pass.id,
          {"reference": admission_pass.reference})
    db.session.commit()
    return ok(admission_pass.to_dict(), message="Admission pass revoked")


def _staff_role(*roles):
    membership = ZeroQStaff.query.filter_by(user_id=g.user.id, school_id=g.user.school_id).first()
    return membership if membership and membership.role in roles else None


def _public_placement(index, phone):
    matches = ZeroQPlacement.query.filter_by(kjsea_index=index, parent_phone=phone).limit(2).all()
    return matches[0] if len(matches) == 1 else None


@bp.post("/lookup")
def public_lookup():
    """Public status lookup. It never returns a QR bearer token or private file URL."""
    payload = request.get_json(silent=True) or {}
    index = (payload.get("kjsea_index") or "").strip().upper()
    phone = normalize_phone(payload.get("parent_phone"))
    if not index or len(index) > 40 or not phone:
        return err("Enter a valid KJSEA index number and Kenyan parent phone", 422)
    placement = _public_placement(index, phone)
    if not placement:
        return err("No matching placement was found. Check the details or contact the school.", 404)
    application = placement.application
    reviews = {review.document_id: review.status for review in ZeroQDocumentReview.query.filter_by(
        school_id=placement.school_id).all()}
    documents = [{"type": doc.doc_type, "status": reviews.get(doc.id, "pending")}
                 for doc in application.documents]
    slot = placement.slot
    return ok({
        "applicant": application.to_dict(),
        "school": application.applicant.school.to_dict(public=True),
        "placement_status": placement.placement_status,
        "application_status": application.status,
        "documents": documents,
        "documents_complete": bool(documents) and all(doc["status"] == "verified" for doc in documents),
        "reporting_slot": ({"id": slot.id, "starts_at": slot.starts_at.isoformat(),
                           "ends_at": slot.ends_at.isoformat()} if slot else None),
    })


@bp.post("/public/slots")
def public_reporting_slots():
    payload = request.get_json(silent=True) or {}
    index = (payload.get("kjsea_index") or "").strip().upper()
    phone = normalize_phone(payload.get("parent_phone"))
    placement = _public_placement(index, phone) if index and phone else None
    if not placement:
        return err("No matching placement was found", 404)
    slots = ZeroQReportingSlot.query.filter_by(school_id=placement.school_id).filter(
        ZeroQReportingSlot.starts_at > datetime.utcnow()).order_by(ZeroQReportingSlot.starts_at.asc()).all()
    result = []
    for slot in slots:
        booked = ZeroQPlacement.query.filter_by(school_id=placement.school_id, slot_id=slot.id).count()
        if booked < slot.capacity:
            result.append({"id": slot.id, "starts_at": slot.starts_at.isoformat(),
                           "ends_at": slot.ends_at.isoformat(), "remaining": slot.capacity - booked})
    return ok(result)


@bp.post("/public/slot")
def public_book_slot():
    payload = request.get_json(silent=True) or {}
    index = (payload.get("kjsea_index") or "").strip().upper()
    phone = normalize_phone(payload.get("parent_phone"))
    slot_id = payload.get("slot_id")
    if not index or not phone or not slot_id:
        return err("Enter your KJSEA index, parent phone and reporting slot", 422)
    placement = ZeroQPlacement.query.filter_by(kjsea_index=index, parent_phone=phone).first()
    if not placement:
        return err("No matching placement was found", 404)
    slot = ZeroQReportingSlot.query.filter_by(id=slot_id, school_id=placement.school_id).with_for_update().first()
    if not slot or slot.starts_at <= datetime.utcnow():
        return err("This reporting slot is unavailable", 404)
    booked = ZeroQPlacement.query.filter_by(school_id=placement.school_id, slot_id=slot.id).count()
    if booked >= slot.capacity:
        return err("This reporting slot is full", 409)
    placement.slot_id = slot.id
    audit("zeroq.slot.booked", "placement", placement.id, {"slot_id": slot.id})
    db.session.commit()
    return ok({"slot_id": slot.id, "starts_at": slot.starts_at.isoformat(),
               "ends_at": slot.ends_at.isoformat()})


@bp.get("/staff/applicants")
@roles_required(*ADMIN_ROLES, "teacher", "class_teacher")
def staff_applicants():
    if not _staff_role("officer", "principal"):
        return err("ZeroQ staff access is required", 403)
    rows = ZeroQPlacement.query.filter_by(school_id=g.user.school_id).order_by(
        ZeroQPlacement.created_at.desc()).all()
    output = []
    for placement in rows:
        docs = []
        for document in placement.application.documents:
            review = ZeroQDocumentReview.query.filter_by(document_id=document.id,
                                                         school_id=g.user.school_id).first()
            docs.append({"id": document.id, "type": document.doc_type,
                         "file_name": document.file_name, "status": review.status if review else "pending",
                         "note": review.note if review else None})
        output.append({"id": placement.id, "kjsea_index": placement.kjsea_index,
                       "placement_status": placement.placement_status,
                       "application": placement.application.to_dict(detail=True),
                       "documents": docs, "slot_id": placement.slot_id})
    return ok(output)


@bp.post("/staff/placements")
@roles_required(*ADMIN_ROLES)
def register_placement():
    if not _staff_role("officer", "principal"):
        return err("ZeroQ officer access is required", 403)
    payload = request.get_json(silent=True) or {}
    application = StudentApplication.query.filter_by(
        id=payload.get("application_id"), school_id=g.user.school_id).first()
    index = (payload.get("kjsea_index") or "").strip().upper()
    phone = normalize_phone(payload.get("parent_phone"))
    if not application or application.status not in ("submitted", "under_review", "approved", "enrolled"):
        return err("A submitted application for this school is required", 404)
    if not index or len(index) > 40 or not phone:
        return err("Enter a valid KJSEA index and parent phone", 422)
    if ZeroQPlacement.query.filter_by(school_id=g.user.school_id, kjsea_index=index).first():
        return err("That KJSEA index is already registered for this school", 409)
    placement_status = payload.get("placement_status") or "placed"
    if placement_status not in ("placed", "pending", "not_placed"):
        return err("Placement status must be placed, pending or not_placed", 422)
    placement = ZeroQPlacement(school_id=g.user.school_id, application_id=application.id,
                               kjsea_index=index, parent_phone=phone,
                               placement_status=placement_status)
    db.session.add(placement)
    audit("zeroq.placement.registered", "application", application.id, {"kjsea_index": index})
    db.session.commit()
    return ok({"id": placement.id, "kjsea_index": placement.kjsea_index}, status=201)


@bp.get("/staff/slots")
@roles_required(*ADMIN_ROLES)
def staff_reporting_slots():
    if not _staff_role("officer", "principal"):
        return err("ZeroQ staff access is required", 403)
    slots = ZeroQReportingSlot.query.filter_by(school_id=g.user.school_id).order_by(
        ZeroQReportingSlot.starts_at.asc()).all()
    return ok([{"id": slot.id, "starts_at": slot.starts_at.isoformat(),
                "ends_at": slot.ends_at.isoformat(), "capacity": slot.capacity,
                "booked": ZeroQPlacement.query.filter_by(school_id=g.user.school_id, slot_id=slot.id).count()}
               for slot in slots])


@bp.post("/staff/slots")
@roles_required(*ADMIN_ROLES)
def create_reporting_slot():
    if not _staff_role("officer", "principal"):
        return err("ZeroQ staff access is required", 403)
    payload = request.get_json(silent=True) or {}
    try:
        starts = datetime.fromisoformat(payload.get("starts_at", "").replace("Z", "+00:00")).replace(tzinfo=None)
        ends = datetime.fromisoformat(payload.get("ends_at", "").replace("Z", "+00:00")).replace(tzinfo=None)
        capacity = int(payload.get("capacity", 50))
    except (TypeError, ValueError):
        return err("Enter valid slot dates and capacity", 422)
    if ends <= starts or capacity < 1 or capacity > 1000:
        return err("Slot end must follow its start and capacity must be 1–1000", 422)
    slot = ZeroQReportingSlot(school_id=g.user.school_id, starts_at=starts, ends_at=ends,
                              capacity=capacity, created_by=g.user.id)
    db.session.add(slot)
    audit("zeroq.slot.created", "reporting_slot", None, {"starts_at": starts.isoformat(), "capacity": capacity})
    db.session.commit()
    return ok({"id": slot.id, "starts_at": starts.isoformat(), "ends_at": ends.isoformat(),
               "capacity": capacity, "booked": 0}, status=201)


@bp.post("/staff/documents/<int:document_id>/review")
@roles_required(*ADMIN_ROLES)
def review_document(document_id):
    if not _staff_role("officer", "principal"):
        return err("ZeroQ officer access is required", 403)
    document = ApplicationDocument.query.filter_by(id=document_id, school_id=g.user.school_id).first()
    if not document:
        return err("Document not found", 404)
    payload = request.get_json(silent=True) or {}
    status = payload.get("status")
    if status not in ("verified", "rejected"):
        return err("Status must be verified or rejected", 422)
    note = (payload.get("note") or "").strip()
    if status == "rejected" and not note:
        return err("Add a reason when rejecting a document", 422)
    review = ZeroQDocumentReview.query.filter_by(document_id=document.id,
                                                 school_id=g.user.school_id).first()
    if not review:
        review = ZeroQDocumentReview(document_id=document.id, school_id=g.user.school_id)
        db.session.add(review)
    review.status, review.note, review.checked_by = status, note or None, g.user.id
    audit("zeroq.document." + status, "application_document", document.id, {"note": note})
    db.session.commit()
    return ok({"document_id": document.id, "status": review.status, "note": review.note})


@bp.get("/principal/overview")
@roles_required(*ADMIN_ROLES)
def principal_overview():
    if not _staff_role("principal"):
        return err("ZeroQ principal access is required", 403)
    school_id = g.user.school_id
    placements = ZeroQPlacement.query.filter_by(school_id=school_id).all()
    passes = ZeroQPass.query.filter_by(school_id=school_id).all()
    docs_ok = 0
    for placement in placements:
        documents = placement.application.documents
        if documents and all((ZeroQDocumentReview.query.filter_by(
                document_id=doc.id, school_id=school_id).first() or
                ZeroQDocumentReview(status="pending")).status == "verified" for doc in documents):
            docs_ok += 1
    today = date.today()
    logs = AuditLog.query.filter_by(school_id=school_id).order_by(
        AuditLog.created_at.desc()).limit(20).all()
    return ok({
        "placed": len(placements),
        "docs_ok": docs_ok,
        "admitted_today": sum(bool(item.used_at) and item.used_at.date() == today for item in passes),
        "pending": sum(item.application.status in ("submitted", "under_review", "changes_required")
                       for item in placements),
        "audit": [{"action": item.action, "created_at": item.created_at.isoformat(),
                   "entity": item.entity, "entity_id": item.entity_id} for item in logs],
    })


@bp.post("/sms")
@roles_required(*ADMIN_ROLES)
def sms_readiness_stub():
    return err("SMS provider integration is not configured yet (TODO).", 501)


@bp.post("/ussd")
def ussd_readiness_stub():
    return err("USSD provider integration is not configured yet (TODO).", 501)
