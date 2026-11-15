import cors from 'cors'; import express, {NextFunction, Request, Response} from 'express'; import helmet from 'helmet'; import {authRouter} from './auth-routes.js'; import {config} from './config.js';
export const app=express(); app.use(helmet()); const corsMiddleware=cors({origin:(origin,callback)=>callback(null,!origin||config.CORS_ORIGINS.includes(origin))}); app.use((req,res,next)=>{const origin=req.header('origin');if(origin&&!config.CORS_ORIGINS.includes(origin))return res.status(403).json({error:{code:'CORS_ORIGIN_NOT_ALLOWED',message:'Origin not allowed'}});return corsMiddleware(req,res,next);}); app.use(express.json({limit:'1mb'}));
app.use((req,_res,next)=>{console.log(JSON.stringify({method:req.method,path:req.path,timestamp:new Date().toISOString()})); next();});
app.get('/api/health',(_req,res)=>res.json({status:'ok',service:'pasakay-api',timestamp:new Date().toISOString()}));
app.use('/api/auth',authRouter);
app.use((_req,res)=>res.status(404).json({error:{code:'NOT_FOUND',message:'Route not found'}}));
app.use((error:unknown,_req:Request,res:Response,_next:NextFunction)=>{console.error(error); res.status(500).json({error:{code:'INTERNAL_ERROR',message:'An unexpected error occurred'}});});
