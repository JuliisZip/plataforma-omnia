import { Router } from 'express';
import { uuidSchema } from '../../shared/validation.js';
import { requireAuth,requireRole } from '../auth/auth.middleware.js';
import { db } from '../../shared/database.js';
import { AppError } from '../../shared/errors.js';
export const favoritosRouter=Router();favoritosRouter.use(requireAuth,requireRole('professor'));
favoritosRouter.get('/',async(_req,res)=>{const rows=await db.favorito.findMany({where:{usuarioId:res.locals.auth.usuario.id},select:{atividadeId:true}});res.json({success:true,data:rows.map(r=>r.atividadeId)})});
favoritosRouter.put('/:atividadeId',async(req,res)=>{const atividadeId=uuidSchema.parse(req.params.atividadeId),usuarioId=res.locals.auth.usuario.id;const a=await db.atividade.findFirst({where:{id:atividadeId,autorId:usuarioId},select:{id:true}});if(!a)throw new AppError(404,'NOT_FOUND','Atividade não encontrada.');await db.favorito.upsert({where:{usuarioId_atividadeId:{usuarioId,atividadeId}},create:{usuarioId,atividadeId},update:{}});res.json({success:true,data:{atividadeId,favorita:true}})});
favoritosRouter.delete('/:atividadeId',async(req,res)=>{const atividadeId=uuidSchema.parse(req.params.atividadeId);await db.favorito.deleteMany({where:{usuarioId:res.locals.auth.usuario.id,atividadeId}});res.status(204).end()});
