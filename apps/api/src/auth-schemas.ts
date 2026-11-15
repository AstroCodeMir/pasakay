import {z} from 'zod';
export const registerSchema=z.object({fullName:z.string().trim().min(2).max(160),email:z.string().trim().toLowerCase().email().max(254),password:z.string().min(12).max(128),role:z.string().optional()}).strict().superRefine((value,ctx)=>{if(value.role!==undefined)ctx.addIssue({code:z.ZodIssueCode.custom,path:['role'],message:'Public registration cannot submit a role'});});
export const loginSchema=z.object({email:z.string().trim().toLowerCase().email().max(254),password:z.string().min(1).max(128)}).strict();
export const refreshSchema=z.object({refreshToken:z.string().min(32).max(512)}).strict();
export const profileSchema=z.object({fullName:z.string().trim().min(2).max(160)}).strict();
