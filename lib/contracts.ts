import { z } from 'zod';
const text=z.string().trim().min(1).max(250),lab=z.union([z.literal(0),z.literal(1)]),quantity=z.number().int().min(1).max(1000000);
const label=z.string().trim().min(1).max(60);
const product={name:text,code:text,category:z.string().max(250).optional(),details:z.string().max(250).optional(),minimum:z.number().int().min(0)};
export const actionSchema=z.discriminatedUnion('type',[
 z.object({type:z.literal('staff'),lab,name:label}),
 z.object({type:z.literal('toggleStaff'),lab,employee:text}),
 z.object({type:z.literal('newOrder'),lab,store:lab,number:label.optional(),employee:text.optional(),client:z.string().trim().max(100),note:z.string().trim().max(250)}),
 z.object({type:z.literal('consume'),order:text,employee:text.optional(),note:z.string().trim().max(250).optional(),items:z.array(z.object({product:text,quantity,eye:z.enum(['OD','OE','Não aplicável'])})).min(1).max(100)}),
 z.object({type:z.literal('returnMaterial'),order:text,line:text,quantity,note:text}),
 z.object({type:z.literal('orderStatus'),order:text,status:z.enum(['Em produção','Concluída','Cancelada']),note:z.string().trim().max(250)}),
 z.object({type:z.literal('startCount'),lab,blind:z.boolean(),scope:z.enum(['Geral','Parcial','Categoria']),category:text.optional(),products:z.array(text).optional()}),
 z.object({type:z.literal('saveCount'),count:text,values:z.array(z.object({product:text,value:z.number().int().min(0).max(Number.MAX_SAFE_INTEGER)})).min(1)}),
 z.object({type:z.literal('finishCount'),count:text}),
 z.object({type:z.literal('reviewCount'),count:text,decision:z.enum(['approve','reject','recount','cancel']),note:text}),
 z.object({type:z.literal('lab'),lab,name:label,manager:text.nullable()}),
 z.object({type:z.literal('place'),lab,id:text.optional(),sector:label,cabinet:z.string().trim().max(60),shelf:z.string().trim().max(60)}),
 z.object({type:z.literal('assign'),lab,product:text,place:text.nullable()}),
 z.object({type:z.literal('product'),...product,unit:text}),
 z.object({type:z.literal('editProduct'),...product,product:text}),
 z.object({type:z.literal('movement'),product:text,lab,quantity,direction:z.enum(['in','out']),reason:text}),
 z.object({type:z.literal('request'),lab,priority:z.enum(['Normal','Urgente','Muito urgente']),note:z.string().trim().max(250),items:z.array(z.object({product:text,quantity})).min(1).max(100)}),
 z.object({type:z.literal('approveRequest'),request:text,quantities:z.array(quantity.or(z.literal(0))).min(1).max(100),note:z.string().trim().max(250)}),
 z.object({type:z.literal('rejectRequest'),request:text,note:text}),
 z.object({type:z.literal('cancelRequest'),request:text,note:text}),
 z.object({type:z.literal('transfer'),from:lab,to:lab,items:z.array(z.object({product:text,quantity})).min(1).max(100)}),
 z.object({type:z.literal('pickup'),transfer:text,carrier:text}),
 z.object({type:z.literal('cancel'),transfer:text,note:text}),
 z.object({type:z.literal('settle'),transfer:text,issue:text,note:text,resolution:z.enum(['return','loss','accept','correct','reject','arrived'])}),
 z.object({type:z.literal('receive'),transfer:text,note:z.string().trim().max(250).optional(),extras:z.array(z.object({kind:z.enum(['Excedente','Produto incorreto']),label:text,quantity})).max(50).optional(),items:z.array(z.object({product:text,damaged:z.number().int().nonnegative().optional(),quantity:z.number().int().min(0).max(1000000)})).min(1).max(100)}),
 z.object({type:z.literal('resolve'),transfer:text,product:text,quantity,carrier:text.optional(),resolution:z.enum(['forgot','resend','return','reportLoss','correction']),note:text})
]);
export const inventoryRequest=z.object({revision:z.number().int().nonnegative(),action:actionSchema});
