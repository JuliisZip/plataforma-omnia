import api from "./api";
import type { RegistroValidacaoCuradoria } from "../types/curadoria.types";
export async function getHistoricoValidacoes(): Promise<RegistroValidacaoCuradoria[]> {
  return (await api.get('/curadoria/historico')).data.data;
}
