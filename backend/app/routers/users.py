from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..auth import current_user, hash_token, new_token
from ..db import get_db
from ..models import Contact, User
from ..schemas import ContactIn, ContactOut, UserCreate, UserCreated, UserOut

router = APIRouter(prefix="/api", tags=["users"])


@router.post("/users", response_model=UserCreated, status_code=201)
def register(body: UserCreate, db: Session = Depends(get_db)):
    """Register this device. Re-registering the same phone issues a new token (e.g. new phone)."""
    token = new_token()
    user = db.scalar(select(User).where(User.phone == body.phone))
    if not user:
        user = User(phone=body.phone)
        db.add(user)
    user.name = body.name
    user.blood_group = body.blood_group
    user.home_address = body.home_address
    user.token_hash = hash_token(token)
    db.commit()
    return UserCreated(**_out(user).model_dump(), token=token)


def _out(user: User) -> UserOut:
    return UserOut(id=user.id, name=user.name, phone=user.phone,
                   blood_group=user.blood_group or "", home_address=user.home_address or "")


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(current_user)):
    return _out(user)


@router.get("/contacts", response_model=list[ContactOut])
def list_contacts(user: User = Depends(current_user)):
    return [ContactOut(id=c.id, name=c.name, phone=c.phone, relation=c.relation) for c in user.contacts]


@router.post("/contacts", response_model=ContactOut, status_code=201)
def add_contact(body: ContactIn, user: User = Depends(current_user), db: Session = Depends(get_db)):
    if len(user.contacts) >= 10:
        raise HTTPException(400, "maximum 10 emergency contacts")
    if any(c.phone == body.phone for c in user.contacts):
        raise HTTPException(409, "contact already added")
    c = Contact(user_id=user.id, name=body.name, phone=body.phone, relation=body.relation)
    db.add(c)
    db.commit()
    return ContactOut(id=c.id, name=c.name, phone=c.phone, relation=c.relation)


@router.delete("/contacts/{contact_id}", status_code=204)
def delete_contact(contact_id: int, user: User = Depends(current_user), db: Session = Depends(get_db)):
    c = db.get(Contact, contact_id)
    if not c or c.user_id != user.id:
        raise HTTPException(404, "contact not found")
    db.delete(c)
    db.commit()
