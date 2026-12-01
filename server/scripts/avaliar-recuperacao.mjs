// Executar no diretório server com DATABASE_URL de PostgreSQL descartável.
import pg from 'pg';
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
const url = new URL(process.env.DATABASE_URL);
if (!['localhost','127.0.0.1'].includes(url.hostname) || !url.pathname.endsWith('_test')) throw Error('Banco de ensaio obrigatório');
const db = new pg.Client({connectionString:url.href});
await db.connect();
try {
const ler = path => JSON.parse(readFileSync(new URL(path,import.meta.url),'utf8'));
const f=ler('../tests/fixtures/recuperacao-pt.json');
const externos=ler('../src/modules/biblioteca/catalogo-externo.json').filter(x=>x.estado==='disponivel');
const itens=f.corpus.map(([id,titulo,descricao])=>({id,titulo,descricao,objetivos:[],disciplina:'',nivel:'',externo:false}));
externos.forEach((x,i)=>itens.push({...x,id:'X'+i,objetivos:x.palavrasChave,externo:true}));
const demos=f.corpus.map(([id])=>id);
const linguistica=async texto=>(await db.query("select tsvector_to_array(to_tsvector('pg_catalog.portuguese',$1)) as t",[texto])).rows[0].t;
const tokens=t=>t.toLowerCase().normalize('NFC').match(/[\p{L}\p{N}]+/gu)??[];
for(const item of itens) item.tokens=tokens([item.titulo,...item.objetivos,item.descricao,item.disciplina,item.nivel].join(' '));
const idf=new Map();
for(const t of new Set(itens.flatMap(x=>x.tokens))) idf.set(t,1+Math.log((1+itens.length)/(1+itens.filter(x=>x.tokens.includes(t)).length)));
function vetor(ts){const m=new Map();for(const t of ts)m.set(t,(m.get(t)??0)+(idf.get(t)??0));return m}
function norma(v){return Math.sqrt([...v.values()].reduce((a,x)=>a+x*x,0))}
function cosseno(a,b){let n=0;for(const [t,v] of a)n+=v*(b.get(t)??0);return n/(norma(a)*norma(b)||1)}
for(const x of itens)x.pesos=vetor(x.tokens);
await db.query('create temporary table corpus (id text, texto text, v tsvector)');
for(const x of itens)await db.query('insert into corpus values($1,$2,public.biblioteca_vetor_pt($3,$4,$5,$6,$7,$8))',[x.id,x.tokens.join(' '),x.titulo,x.objetivos,x.disciplina,x.nivel,x.descricao,[]]);
async function rank(m,texto){const ts=tokens(texto);
 if(!ts.length||ts.every(t=>['material','atividade','exercício'].includes(t))||!(await linguistica(texto)).length)return [];
 if(m==='literal')return (await db.query("select id,1 as score,1 as cobertura from corpus where strpos(texto,$1)>0 order by id",[ts.join(' ')])).rows;
 if(m==='tfidf'){const v=vetor(ts);return itens.map(x=>({id:x.id,score:cosseno(v,x.pesos),cobertura:cosseno(v,x.pesos)})).filter(x=>x.score>0).sort(ordem)}
 return (await db.query(`with termos as (select tsvector_to_array(to_tsvector('portuguese',$1)) palavras),
 q as (select palavras,(select string_agg(quote_literal(p),' | ')::tsquery from unnest(palavras)p) ts from termos)
 select id,ts_rank_cd(v,ts) score,(select count(*)::float8 from unnest(palavras)p where v @@ quote_literal(p)::tsquery)/cardinality(palavras) cobertura
 from corpus cross join q where v @@ ts order by score desc,id`,[texto])).rows;
}
function ordem(a,b){return b.score-a.score||a.id.localeCompare(b.id)}
async function medir(m,grupo){const linhas=[];
 for(const [texto,alvo] of grupo){const inicio=performance.now();const ranking=await rank(m,texto);
 linhas.push({alvo,ranking,ms:performance.now()-inicio,rels:demos.includes(alvo)?[alvo,...(f.relacionados[alvo]??[])]:[],texto})}return linhas}
function avaliar(linhas,limiar){let p=0,r=0,dcg=0,mrr=0,hit=0,n=0,x=0,indevido=0,acerto=0,cobertos=0,max=0;
 for(const l of linhas){const aceitos=l.ranking.filter(v=>v.cobertura>=limiar);
 const internos=aceitos.filter(v=>demos.includes(v.id)).slice(0,3);
 const refs=internos.length?[]:aceitos.filter(v=>!demos.includes(v.id)).slice(0,3);
 if(refs.length||internos.length)cobertos++;
 if(l.alvo==='externo'){x++;const esperado=/raz[õã]|proporç|quantidades/i.test(l.texto)?'X0':'X1';if(refs.some(v=>v.id===esperado))acerto++}
 if(!l.rels.length)continue;
 n++;if(refs.length)indevido++;const pos=internos.map((v,i)=>l.rels.includes(v.id)?i+1:0).filter(Boolean);
 p+=pos.length/3;r+=pos.length/l.rels.length;hit+=Number(pos.length>0);mrr+=pos.length?1/pos[0]:0;max+=Math.min(3,l.rels.length)/3;
 const desconto=k=>1/Math.log2(k+1);dcg+=pos.reduce((a,k)=>a+desconto(k),0)/l.rels.slice(0,3).reduce((a,_,i)=>a+desconto(i+1),0);
 }
 return {limiar,consultas:linhas.length,n,x,precision:p/n,recall:r/n,ndcg:dcg/n,mrr:mrr/n,hit:hit/n,max:max/n,indevido:indevido/n,externo:acerto/x,cobertura:cobertos/linhas.length,mediaMs:linhas.reduce((a,l)=>a+l.ms,0)/linhas.length};
}
for(const m of ['literal','fts','tfidf']){const cal=await medir(m,f.calibracao);
 const op=(m==='literal'?[1]:m==='fts'?[0.5,0.67,1]:[0.15,0.3,0.5]).map(v=>avaliar(cal,v));
 const criterio=o=>o.ndcg+o.externo-o.indevido;
 op.sort((a,b)=>criterio(b)-criterio(a)||b.limiar-a.limiar);
 console.log(JSON.stringify({metodo:m,calibracao:op[0],avaliacao:avaliar(await medir(m,f.avaliacao),op[0].limiar)}));}
} finally {await db.end()}
