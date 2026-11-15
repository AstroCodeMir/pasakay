import {beforeEach,describe,expect,it,vi} from 'vitest';
import type {NextFunction,Request,Response} from 'express';

process.env.NODE_ENV='test';
process.env.JWT_SECRET='test-only-secret-that-is-long-enough-for-tests-123456789';

const {requireAuth,requireRoles,requireScope}=await import('./auth-middleware.js');
const {verifyAccess}=await import('./auth-service.js');
const {ScopeAssignment}=await import('./models.js');
const {profileSchema,registerSchema}=await import('./auth-schemas.js');

type TestResponse={statusCode:number;body:unknown;status:ReturnType<typeof vi.fn>;json:ReturnType<typeof vi.fn>};

function response():TestResponse{
  const result={statusCode:200,body:undefined as unknown,status:vi.fn(),json:vi.fn()};
  result.status.mockImplementation((status:number)=>{result.statusCode=status;return result;});
  result.json.mockImplementation((body:unknown)=>{result.body=body;return result;});
  return result;
}

function request(auth?:{userId:string;role:'PASSENGER'|'OPERATOR'|'PORT_PERSONNEL'|'LGU_ADMIN'|'SUPER_ADMIN';sessionId:string}){
  return {auth,header:vi.fn((name:string)=>name.toLowerCase()==='authorization'?auth?'Bearer valid-token':undefined:undefined)} as unknown as Request;
}

const next=vi.fn() as unknown as NextFunction;
const activeUser={id:'user-1',role:'PASSENGER',accountStatus:'ACTIVE'} as never;
const activeSession={id:'session-1',revokedAt:null,expiresAt:new Date(Date.now()+60_000)} as never;

describe('authorization middleware',()=>{
  beforeEach(()=>{
    vi.clearAllMocks();
    vi.spyOn(ScopeAssignment,'findOne').mockResolvedValue(null);
  });

  describe('requireAuth',()=>{
    it('returns 401 when the authorization header is missing',async()=>{
      const res=response();
      await requireAuth(request(),res as unknown as Response,next);
      expect(res.statusCode).toBe(401);
      expect(res.body).toEqual({error:{code:'UNAUTHENTICATED',message:'Authentication required'}});
      expect(next).not.toHaveBeenCalled();
    });

    it('returns 401 when access-token verification fails',async()=>{
      const res=response();
      const verifier=vi.spyOn(await import('./auth-service.js'),'verifyAccess').mockRejectedValue(new Error('invalid'));
      await requireAuth(request({userId:'user-1',role:'PASSENGER',sessionId:'session-1'}),res as unknown as Response,next);
      expect(verifier).toHaveBeenCalledWith('valid-token');
      expect(res.statusCode).toBe(401);
      expect(next).not.toHaveBeenCalled();
    });

    it('attaches the verified principal and calls next for a valid active session',async()=>{
      const res=response();
      vi.spyOn(await import('./auth-service.js'),'verifyAccess').mockResolvedValue({user:activeUser,session:activeSession} as never);
      const req=request({userId:'placeholder',role:'PASSENGER',sessionId:'placeholder'});
      await requireAuth(req,res as unknown as Response,next);
      expect(req.auth).toEqual({userId:'user-1',role:'PASSENGER',sessionId:'session-1'});
      expect(next).toHaveBeenCalled();
      expect(res.statusCode).toBe(200);
    });
  });

  describe('requireRoles',()=>{
    it.each(['PASSENGER','OPERATOR','PORT_PERSONNEL','LGU_ADMIN','SUPER_ADMIN'] as const)('allows the supported role %s when listed',role=>{
      const res=response();
      requireRoles(role)(request({userId:'user-1',role,sessionId:'session-1'}),res as unknown as Response,next);
      expect(next).toHaveBeenCalled();
      expect(res.statusCode).toBe(200);
    });

    it('allows a principal matching one of multiple permitted roles',()=>{
      const res=response();
      requireRoles('PORT_PERSONNEL','SUPER_ADMIN')(request({userId:'user-1',role:'SUPER_ADMIN',sessionId:'session-1'}),res as unknown as Response,next);
      expect(next).toHaveBeenCalled();
    });

    it('returns 403 for a disallowed role',()=>{
      const res=response();
      requireRoles('SUPER_ADMIN')(request({userId:'user-1',role:'LGU_ADMIN',sessionId:'session-1'}),res as unknown as Response,next);
      expect(res.statusCode).toBe(403);
      expect(res.body).toEqual({error:{code:'FORBIDDEN',message:'Insufficient permissions'}});
    });

    it('returns 401 when role middleware runs without an authenticated principal',()=>{
      const res=response();
      requireRoles('SUPER_ADMIN')(request(),res as unknown as Response,next);
      expect(res.statusCode).toBe(401);
      expect(res.body).toEqual({error:{code:'UNAUTHENTICATED',message:'Authentication required'}});
    });
  });

  describe('requireScope',()=>{
    it('allows a matching OPERATOR assignment',async()=>{
      const res=response();
      vi.spyOn(ScopeAssignment,'findOne').mockResolvedValue({id:'assignment-1'} as never);
      const req={...request({userId:'user-1',role:'OPERATOR',sessionId:'session-1'}),params:{operatorId:'operator-1'}} as unknown as Request;
      await requireScope('OPERATOR',request=>String(request.params?.operatorId))(req,res as unknown as Response,next);
      expect(ScopeAssignment.findOne).toHaveBeenCalledWith({where:{userId:'user-1',scopeType:'OPERATOR',scopeId:'operator-1'}});
      expect(next).toHaveBeenCalled();
    });

    it('denies a mismatched or missing assignment with 403',async()=>{
      const res=response();
      await requireScope('PORT',req=>String(req.params?.portId))(request({userId:'user-1',role:'PORT_PERSONNEL',sessionId:'session-1'}),res as unknown as Response,next);
      expect(res.statusCode).toBe(403);
      expect(res.body).toEqual({error:{code:'FORBIDDEN',message:'Resource is outside your authorized scope'}});
      expect(next).not.toHaveBeenCalled();
    });

    it('allows either of multiple individual PORT assignments and denies an unassigned port',async()=>{
      const assignedPorts=new Set(['port-alabat','port-atimonan']);
      vi.spyOn(ScopeAssignment,'findOne').mockImplementation(async options=>assignedPorts.has(String((options as {where:{scopeId:string}}).where.scopeId))?({id:'assignment'} as never):null);
      const middleware=requireScope('PORT',req=>String(req.params?.portId));
      for(const portId of assignedPorts){
        const res=response();
        const req={...request({userId:'user-1',role:'PORT_PERSONNEL',sessionId:'session-1'}),params:{portId}} as unknown as Request;
        await middleware(req,res as unknown as Response,next);
        expect(res.statusCode).toBe(200);
      }
      const denied=response();
      const deniedReq={...request({userId:'user-1',role:'PORT_PERSONNEL',sessionId:'session-1'}),params:{portId:'port-perez'}} as unknown as Request;
      await middleware(deniedReq,denied as unknown as Response,next);
      expect(denied.statusCode).toBe(403);
    });

    it('keeps Alabat, Atimonan, and Perez LGU scopes isolated',async()=>{
      vi.spyOn(ScopeAssignment,'findOne').mockImplementation(async options=>String((options as {where:{scopeId:string}}).where.scopeId)==='lgu-alabat'?({id:'assignment'} as never):null);
      const middleware=requireScope('LGU',req=>String(req.params?.lguId));
      const allowed=response();
      await middleware({...request({userId:'user-1',role:'LGU_ADMIN',sessionId:'session-1'}),params:{lguId:'lgu-alabat'}} as unknown as Request,allowed as unknown as Response,next);
      expect(allowed.statusCode).toBe(200);
      const denied=response();
      await middleware({...request({userId:'user-1',role:'LGU_ADMIN',sessionId:'session-1'}),params:{lguId:'lgu-atimonan'}} as unknown as Request,denied as unknown as Response,next);
      expect(denied.statusCode).toBe(403);
    });

    it('allows SUPER_ADMIN to bypass scope lookup',async()=>{
      const res=response();
      await requireScope('PORT',req=>String(req.params?.portId))(request({userId:'admin-1',role:'SUPER_ADMIN',sessionId:'session-1'}),res as unknown as Response,next);
      expect(ScopeAssignment.findOne).not.toHaveBeenCalled();
      expect(next).toHaveBeenCalled();
    });

    it('returns 401 when scope middleware runs without an authenticated principal',async()=>{
      const res=response();
      await requireScope('LGU',req=>String(req.params?.lguId))(request(),res as unknown as Response,next);
      expect(res.statusCode).toBe(401);
      expect(res.body).toEqual({error:{code:'UNAUTHENTICATED',message:'Authentication required'}});
    });
  });

  describe('role and scope security boundaries',()=>{
    it('rejects privileged role assignment during public registration',()=>{
      expect(registerSchema.safeParse({fullName:'Passenger User',email:'passenger@example.com',password:'correct horse battery staple',role:'SUPER_ADMIN'}).success).toBe(false);
    });

    it('accepts only fullName in profile updates, preventing role and status changes',()=>{
      expect(profileSchema.safeParse({fullName:'Updated User',role:'SUPER_ADMIN'}).success).toBe(false);
      expect(profileSchema.safeParse({fullName:'Updated User',accountStatus:'DISABLED'}).success).toBe(false);
      expect(profileSchema.safeParse({fullName:'Updated User'}).success).toBe(true);
    });

    it('models the approved assignment boundary as SUPER_ADMIN-only policy',()=>{
      const res=response();
      requireRoles('SUPER_ADMIN')(request({userId:'admin-1',role:'SUPER_ADMIN',sessionId:'session-1'}),res as unknown as Response,next);
      expect(next).toHaveBeenCalled();
      const denied=response();
      requireRoles('SUPER_ADMIN')(request({userId:'lgu-admin-1',role:'LGU_ADMIN',sessionId:'session-1'}),denied as unknown as Response,next);
      expect(denied.statusCode).toBe(403);
    });
  });
});
