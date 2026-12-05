import api from '../services/api';
export async function getAtividadesFavoritas(): Promise<string[]> {
  return (await api.get<{data:string[]}>('/favoritos')).data.data;
}
export async function toggleAtividadeFavorita(atividadeId:string):Promise<boolean>{
  const ids=await getAtividadesFavoritas();
  if(ids.includes(atividadeId)){await api.delete('/favoritos/'+atividadeId);return false;}
  await api.put('/favoritos/'+atividadeId);return true;
}
