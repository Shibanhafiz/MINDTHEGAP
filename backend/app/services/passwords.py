from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError

_hasher = PasswordHasher(time_cost=3, memory_cost=65536, parallelism=4)


def hash_password(password: str) -> str:
    """Hash a password with Argon2id (time_cost=3, memory_cost=64 MiB, parallelism=4).

    Plaintext is never stored; only the encoded hash is persisted. Verification
    never logs or echoes the password or hash.
    """
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    """Return True iff ``password`` matches; invalid hashes and mismatches are False.

    Failures are intentionally indistinguishable to callers; no secret material
    is included in any error message.
    """
    try:
        return _hasher.verify(password_hash, password)
    except (VerifyMismatchError, InvalidHashError):
        return False


def needs_rehash(password_hash: str) -> bool:
    """Return True if an existing hash uses outdated parameters.

    Note: this helper is available but NOT called on login; automatically
    rehashing legacy hashes on successful authentication would be a separate,
    explicitly approved change (no automatic password migration is performed).
    """
    return _hasher.check_needs_rehash(password_hash)
