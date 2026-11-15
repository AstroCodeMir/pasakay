import {afterAll,beforeAll,describe,expect,it} from 'vitest';
import request from 'supertest';
process.env.NODE_ENV='test'; process.env.JWT_SECRET=process.env.JWT_SECRET??'test-only-secret-that-is-long-enough-for-tests-123456789';
const {sequelize}=await import('./db.js');
const {RefreshSession}=await import('./models.js');
const {register,refresh,logout}=await import('./auth-service.js');
const {up}=await import('./migrations/001-create-auth-tables.js');
const {app}=await import('./app.js');

const databaseName=process.env.MYSQL_DATABASE??'';
const enabled=process.env.RUN_MYSQL_INTEGRATION==='1'&&process.env.NODE_ENV==='test'&&/^pasakay_[a-z0-9_]*_test$/i.test(databaseName);
const suite=enabled?describe:describe.skip;

suite('passenger authentication MySQL integration',()=>{
  beforeAll(async()=>{
    await sequelize.authenticate();
    await up(sequelize.getQueryInterface());
  });
  afterAll(async()=>{
    await sequelize.close();
  });

  it('creates normalized passenger accounts and isolates /me ownership',async()=>{
    const first=await register({fullName:'Passenger One',email:'  ONE@Example.COM ',password:'correct horse battery staple'});
    await expect(register({fullName:'Passenger Duplicate',email:'one@example.com',password:'correct horse battery staple'})).rejects.toThrow();
    const response=await request(app).get('/api/auth/me').set('Authorization',`Bearer ${first.accessToken}`);
    expect(response.status).toBe(200); expect(response.body.email).toBe('one@example.com'); expect(response.body.passwordHash).toBeUndefined();
  });

  it('rotates refresh tokens and revokes the family after reuse',async()=>{
    const created=await register({fullName:'Rotation User',email:'rotation@example.com',password:'correct horse battery staple'});
    const rotated=await refresh(created.refreshToken);
    await expect(refresh(created.refreshToken)).rejects.toThrow('REFRESH_TOKEN_REUSE');
    const sessions=await RefreshSession.findAll({where:{familyId:(await RefreshSession.findOne({where:{userId:rotated.user.id}}))!.familyId}});
    expect(sessions).toHaveLength(2);
    expect(sessions.every(session=>session.revokedAt!==null)).toBe(true);
  });

  it('allows only one concurrent refresh attempt for one token',async()=>{
    const created=await register({fullName:'Concurrent User',email:'concurrent@example.com',password:'correct horse battery staple'});
    const results=await Promise.allSettled([refresh(created.refreshToken),refresh(created.refreshToken)]);
    expect(results.filter(result=>result.status==='fulfilled')).toHaveLength(1);
    expect(results.filter(result=>result.status==='rejected')).toHaveLength(1);
  });

  it('rejects refresh after logout',async()=>{
    const created=await register({fullName:'Logout User',email:'logout@example.com',password:'correct horse battery staple'});
    await logout(created.refreshToken);
    await expect(refresh(created.refreshToken)).rejects.toThrow();
  });
});
