from typing import Annotated

from fastapi import Depends, HTTPException
from sqlmodel import Session, select

from app.db import get_session
from app.models import User

SessionDep = Annotated[Session, Depends(get_session)]


def get_current_user(session: SessionDep) -> User:
    """Who is asking.

    There is no login yet, so this returns the one local user. To add accounts, replace this
    function's body with a session or token check. Every route already depends on it.
    """
    user = session.exec(select(User).order_by(User.id)).first()
    if user is None:
        raise HTTPException(503, "No user yet. Run: python -m app.seed")
    return user


CurrentUser = Annotated[User, Depends(get_current_user)]
