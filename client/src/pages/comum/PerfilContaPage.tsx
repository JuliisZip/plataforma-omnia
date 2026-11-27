/*
 * Página de perfil e conta. Será responsável pela visualização e edição dos dados do usuário e das configurações da conta.
 */

import { useAuth } from '../../contexts/AuthContext';

import { useTituloPagina } from "../../hooks/useTituloPagina";
/* Página de perfil e conta */
export function PerfilContaPage() {
  useTituloPagina("Perfil e Conta");
  const { usuario } = useAuth();
  return <main className="mx-auto max-w-3xl p-6"><h1 className="mb-6 text-3xl font-bold">Perfil e conta</h1><dl className="space-y-4 rounded-xl border bg-white p-6"><div><dt className="font-semibold">Nome</dt><dd>{usuario?.nome}</dd></div><div><dt className="font-semibold">E-mail</dt><dd>{usuario?.email}</dd></div><div><dt className="font-semibold">Perfil</dt><dd>{usuario?.perfil}</dd></div></dl><p className="mt-4 text-gray-600">A edição dos dados da conta estará disponível em uma próxima etapa.</p></main>;
}
