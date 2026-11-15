import {describe,expect,it} from 'vitest'; import request from 'supertest';
process.env.NODE_ENV='test'; process.env.JWT_SECRET='test-only-secret-that-is-long-enough-for-tests-123456789'; process.env.RATE_LIMIT_LOGIN='2'; process.env.RATE_LIMIT_REGISTER='2'; process.env.RATE_LIMIT_REFRESH='2'; process.env.RATE_LIMIT_LOGOUT='2';
const {app}=await import('./app.js');
async function assertLimited(path:string,body:object){const first=await request(app).post(path).send(body);const second=await request(app).post(path).send(body);const third=await request(app).post(path).send(body);expect(first.status).not.toBe(429);expect(second.status).not.toBe(429);expect(third.status).toBe(429);}
describe('authentication route rate limits',()=>{it('limits login',()=>assertLimited('/api/auth/login',{}));it('limits registration',()=>assertLimited('/api/auth/register',{}));it('limits refresh',()=>assertLimited('/api/auth/refresh',{}));it('limits logout',()=>assertLimited('/api/auth/logout',{}));});
