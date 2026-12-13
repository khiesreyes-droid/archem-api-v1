// auth.js
const token = require('./jwt');

// Returns { user, modulename } on success, or throws an object describing the failure.
function getUserFromRequest(req) {
  const authHeader = req.headers['authorization'];
  const modulename = req.headers['modulename'];

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    const err = new Error('Missing or invalid Authorization header');
    err.status = 401;
    throw err;
  }

  const result = token.decode(authHeader.slice(7)); // strip "Bearer "

  // if (!result.valid) {
  //   const err = new Error(result.expired ? 'Token expired' : (result.errormessage || 'Invalid token'));
  //   err.status = 401;
  //   throw err;
  // }

  return { user: result?.payload?.username ?? null, modulename };
}

module.exports = { getUserFromRequest };