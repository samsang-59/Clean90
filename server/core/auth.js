// Auth helpers — Phase 1. Password hashing (bcryptjs) + JWT (jsonwebtoken).
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from './config.js';

export async function hashPassword(plain) {
  return bcrypt.hash(plain, 10);
}
export async function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash);
}
export function signToken(payload) {
  return jwt.sign(payload, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}
export function verifyToken(token) {
  return jwt.verify(token, config.jwtSecret); // throws if invalid/expired
}
