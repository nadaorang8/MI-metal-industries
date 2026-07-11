/*
# Hash Password Function

## Overview
Creates a PostgreSQL function to hash passwords using bcrypt (pgcrypto).
Used when creating or updating app_users from the frontend.

## Functions
- hash_password(plain_password text) returns text
  - Returns a bcrypt hash of the plain password

## Security
- SECURITY DEFINER so the anon role can call it
- Only returns a hash, never accepts or returns existing hashes
*/

CREATE OR REPLACE FUNCTION hash_password(plain_password text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN crypt(plain_password, gen_salt('bf'));
END;
$$;

GRANT EXECUTE ON FUNCTION hash_password(text) TO anon, authenticated;
