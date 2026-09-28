// auth controller — thin. (Doc 06)
//
// A controller does exactly three things:
//   1. receive the already-validated request, and pull identity from the token
//   2. hand off to the service, which does the real work
//   3. translate the service's result into an HTTP response + status code
//
// No business logic, no SQL, no transactions, no bcrypt, no JWT. If you find
// yourself writing an `if` about the DOMAIN here, it belongs in the service.
import * as authService from '../services/authService.js';

/**
 * POST /api/v1/auth/register
 *
 * | service result                          | HTTP                              |
 * |-----------------------------------------|-----------------------------------|
 * | { ok: true, token, user }                | 201 Created + token              |
 * | { ok: false, field: 'email' }            | 409 Conflict + { field, message }|
 * | { ok: false, field: 'display_name' }     | 409 Conflict + { field, message }|
 *
 * `field` is a machine-readable marker, not just prose: the client uses it to
 * highlight the right input box. If both are taken, the service reports 'email'.
 */
export async function register(req, res, next) {
  // TODO
  // call the service with req.body, then map the result per the table above.
  // Wrap in try/catch and pass anything unexpected to next(err) — the central
  // error handler logs it and returns a 500. Handled failures come back as
  // { ok: false } and are NOT exceptions.

   try{
    const result = await authService.register(req.body);
    

    if(!result.ok){
      const message = result.field === 'email'? 'that email is already registered': 'that display name is taken';
      return res.status(409).json({
        error: message,
        code: 'ALREADY_TAKEN',
        field: result.field
      })
    }

    return res.status(201).json({
        token: result.token ,
        user: result.user
      })

  } catch (err) {
    next(err);
  }

}

/**
 * POST /api/v1/auth/login
 *
 * | service result            | HTTP                             |
 * |---------------------------|----------------------------------|
 * | { ok: true, token, user }  | 200 OK + token                  |
 * | { ok: false }              | 401 Unauthorized + generic msg  |
 *
 * ONE message for every failure: "invalid email or password". Never say which
 * half was wrong, and never vary the status or the body — that difference is
 * exactly what an attacker measures to enumerate registered emails.
 */

 


export async function login(req, res, next) {
  
  try{
    const result = await authService.login(req.body);

    if(!result.ok){
    return res.status(401).json({
      error:'invalid email or password',
      code:'INVALID_CREDENTIALS'
    })
  }

  return res.status(200).json({
        token: result.token ,
        user: result.user
      })

  } catch (err){
    next(err);
  }
  

}
