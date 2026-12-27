"""
Production CLI utilities for ReDeliver:
    python -m app.cli create-admin --email ops@company.com --name "Ops Lead" --password "..."
"""
import argparse
import sys

from sqlalchemy import select

from app.core.auth import hash_password
from app.db.models import OperatorUser
from app.db.session import SessionLocal


def create_admin(email: str, name: str, password: str, role: str = "ops_lead") -> None:
    if len(password) < 8:
        print("Error: password must be at least 8 characters.", file=sys.stderr)
        sys.exit(1)

    db = SessionLocal()
    try:
        clean_email = email.strip().lower()
        user = db.execute(select(OperatorUser).where(OperatorUser.email == clean_email)).scalar_one_or_none()
        if user is None:
            user = OperatorUser(
                email=clean_email,
                name=name.strip(),
                role=role,
                password_hash=hash_password(password),
                is_active=True,
            )
            db.add(user)
            action = "Created"
        else:
            user.name = name.strip()
            user.role = role
            user.password_hash = hash_password(password)
            user.is_active = True
            action = "Updated"
        db.commit()
        print(f"{action} {role} operator: {clean_email}")
    finally:
        db.close()


def main() -> None:
    parser = argparse.ArgumentParser(description="ReDeliver production CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    admin_cmd = sub.add_parser("create-admin", help="Create or update an initial ops_lead account")
    admin_cmd.add_argument("--email", required=True)
    admin_cmd.add_argument("--name", required=True)
    admin_cmd.add_argument("--password", required=True)
    admin_cmd.add_argument("--role", default="ops_lead", choices=["ops_lead", "desk_agent"])

    args = parser.parse_args()
    if args.command == "create-admin":
        create_admin(args.email, args.name, args.password, args.role)


if __name__ == "__main__":
    main()
