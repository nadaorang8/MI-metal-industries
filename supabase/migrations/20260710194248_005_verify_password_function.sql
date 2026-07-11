/*
# Password Verification Function

## Overview
Creates a PostgreSQL function to verify passwords against bcrypt hashes stored in app_users table.
This function is called via supabase.rpc() from the frontend during login.

## Functions
- verify_password(stored_hash text, plain_password text) returns boolean
  - Uses pgcrypto's crypt() to compare the plain password against the stored hash

## Security
- SECURITY DEFINER so the anon role can call it
- Only compares hashes, never returns the hash itself
*/

CREATE OR REPLACE FUNCTION verify_password(stored_hash text, plain_password text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  RETURN crypt(plain_password, stored_hash) = stored_hash;
END;
$$;

GRANT EXECUTE ON FUNCTION verify_password(text, text) TO anon, authenticated;
