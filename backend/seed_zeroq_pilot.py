"""DEMO ONLY: create three isolated Homa Bay ZeroQ pilot schools.

Run only against a disposable/staging database after applying migrations:
ZEROQ_ENABLE_DEMO_SEED=1 ZEROQ_DEMO_PASSWORD='your-long-random-password' python seed_zeroq_pilot.py
"""
import os
from datetime import datetime, timedelta

from app import create_app
from app.extensions import db
from app.models import School, User, Student, StudentApplication, ZeroQStaff, ZeroQPlacement, ZeroQReportingSlot

SCHOOLS = (
    ("Homa Bay ZeroQ Demo School", "zeroq-homabay-demo", "HBY-A"),
    ("Mbita ZeroQ Demo Senior School", "zeroq-mbita-demo", "HBY-B"),
    ("Rangwe ZeroQ Demo Academy", "zeroq-rangwe-demo", "HBY-C"),
)


def seed():
    if os.getenv("ZEROQ_ENABLE_DEMO_SEED") != "1":
        raise SystemExit("Set ZEROQ_ENABLE_DEMO_SEED=1 to confirm this demo-only operation.")
    password = os.getenv("ZEROQ_DEMO_PASSWORD", "")
    if len(password) < 12:
        raise SystemExit("Set ZEROQ_DEMO_PASSWORD to a unique password of at least 12 characters.")
    if any(School.query.filter_by(slug=slug).first() for _, slug, _ in SCHOOLS):
        raise SystemExit("A ZeroQ demo school already exists. Refusing to duplicate pilot data.")

    for number, (name, slug, code) in enumerate(SCHOOLS, start=1):
        school = School(name=name, slug=slug, school_type="senior_secondary", county="Homa Bay",
                        address="Homa Bay County, Kenya", admission_prefix=code, is_demo=True,
                        motto="Smart Admissions. A Brighter Future.")
        db.session.add(school)
        db.session.flush()

        officer = User(school_id=school.id, email=f"officer{number}@{slug}.demo",
                       first_name="Demo", last_name="Officer", role="school_admin")
        principal = User(school_id=school.id, email=f"principal{number}@{slug}.demo",
                         first_name="Demo", last_name="Principal", role="principal")
        gate = User(school_id=school.id, email=f"gate{number}@{slug}.demo",
                    first_name="Demo", last_name="Gate", role="gate_officer")
        for user in (officer, principal, gate):
            user.set_password(password)
            db.session.add(user)
        db.session.flush()

        db.session.add_all([
            ZeroQStaff(user_id=officer.id, school_id=school.id, role="officer"),
            ZeroQStaff(user_id=principal.id, school_id=school.id, role="principal"),
            ZeroQStaff(user_id=gate.id, school_id=school.id, role="gate"),
        ])

        learner = User(school_id=school.id, email=f"learner{number}@{slug}.demo",
                       phone=f"+25470000000{number}", first_name="Amani", last_name=f"Learner{number}",
                       role="student")
        learner.set_password(password)
        db.session.add(learner)
        db.session.flush()

        student = Student(school_id=school.id, user_id=learner.id,
                          admission_number=f"{code}-001", first_name="Amani",
                          last_name=f"Learner{number}", status="active")
        db.session.add(student)
        db.session.flush()

        application = StudentApplication(
            school_id=school.id, applicant_user_id=learner.id, student_id=student.id,
            reference_no=f"{code}-APP-001", status="enrolled",
            first_name="Amani", last_name=f"Learner{number}",
            guardian_name="Demo Parent", guardian_phone=f"+25471100000{number}",
        )
        db.session.add(application)
        db.session.flush()

        placement = ZeroQPlacement(
            school_id=school.id, application_id=application.id,
            kjsea_index=f"DEMO-KJSEA-{number:04d}",
            parent_phone=f"+25471100000{number}", placement_status="placed",
        )
        db.session.add(placement)
        starts = datetime.utcnow() + timedelta(days=7)
        slot = ZeroQReportingSlot(school_id=school.id, starts_at=starts,
                                  ends_at=starts + timedelta(hours=2), capacity=50,
                                  created_by=officer.id)
        db.session.add(slot)
        db.session.flush()
        placement.slot_id = slot.id

    db.session.commit()
    print("Created three DEMO ZeroQ schools in Homa Bay County.")
    print("Demo users use the password supplied in ZEROQ_DEMO_PASSWORD.")
    print("Never run this seed against production.")


app = create_app()
with app.app_context():
    seed()
