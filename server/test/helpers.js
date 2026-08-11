import request from 'supertest';
import mongoose from 'mongoose';
import { connectDB } from '../src/db.js';

export async function loginAs(app, email) {
  if (mongoose.connection.readyState !== 1) {
    await connectDB();
  }
  const res = await request(app).post('/api/auth/login').send({ email, password: 'password123' });
  if (res.status !== 200) throw new Error(`login failed for ${email}: ${JSON.stringify(res.body)}`);
  return res.body.token;
}

export const USERS = {
  admin: 'admin@enterprise.com',
  hr: 'marcus.hr@enterprise.com',
  managerEng: 'david.kim@enterprise.com',
  managerSales: 'priya.nair@enterprise.com',
  emp1: 'alex.turner@enterprise.com',
  emp2: 'sofia.ramirez@enterprise.com',
  empSales: 'liam.chen@enterprise.com',
  empNight: 'nadia.popov@enterprise.com',
};
