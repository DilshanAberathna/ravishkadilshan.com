import {toNodeHandler} from 'better-auth/node';
import {getAuth} from '../lib/auth.js';
import {failure} from '../lib/http.js';
export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  try { return await toNodeHandler(getAuth())(req, res); }
  catch (error) { return failure(res, error); }
}
