// authMiddleware.js
const token = require('./jwt');

function authenticate(req, res, next) {
  const authHeader = req.headers['authorization'];
  const modulename = req.headers['modulename'];

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Missing or invalid Authorization header' });
  }

  const rawToken = authHeader.slice(7); // strip "Bearer "
  const result = token.decode(rawToken);

  // if (!result.valid) {
  //   // Match the React interceptor: a 401 triggers sessionStorage.clear()
  //   // and redirect to /logout on the frontend.
  //   return res.status(401).json({
  //     error: result.expired ? 'Token expired' : (result.errormessage || 'Invalid token'),
  //   });
  // }

  // result.payload is the decoded JWT body — this is "the user"
  req.user = result?.payload ?? null;
  req.modulename = modulename;
  next();
}

module.exports = authenticate;