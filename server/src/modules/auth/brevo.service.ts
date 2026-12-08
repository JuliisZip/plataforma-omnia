// API HTTPS: não requer SMTP, biblioteca adicional ou domínio no código.
// O remetente deve estar verificado e a conta autorizada pelo Brevo.
export async function enviarEmailBrevo(input: {
  apiKey: string;
  remetente: string;
  destinatario: string;
  texto: string;
  link: string;
}): Promise<void> {
  const resposta = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      'api-key': input.apiKey,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      sender: { name: 'Omnia', email: input.remetente },
      to: [{ email: input.destinatario }],
      subject: 'Redefinição de senha — Omnia',
      textContent: input.texto,
      htmlContent: modeloRecuperacao(input.link),
    }),
    signal: AbortSignal.timeout(8000),
  });
  // Não propagar o corpo da resposta, que pode conter dados pessoais.
  if (!resposta.ok) throw new Error('Falha no envio transacional');
}

// O link é criado pelo backend; escape também para uso seguro em atributos HTML.
export function modeloRecuperacao(link: string): string {
  const url = link.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/'/g, '&#39;');
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Redefinição de senha — Omnia</title></head>
<body style="margin:0;padding:0;background:#f3f4f6;color:#1f2937;font-family:Arial,sans-serif;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f4f6;"><tr><td align="center" style="padding:32px 16px;">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border:1px solid #d1d5db;border-radius:12px;">
<tr><td style="padding:28px 28px 20px;border-bottom:1px solid #e5e7eb;"><span style="font-size:30px;line-height:1.2;font-weight:bold;color:#4338ca;">omnia.</span><br><span style="font-size:14px;color:#4b5563;">Educação inclusiva</span></td></tr>
<tr><td style="padding:28px;font-size:16px;line-height:1.6;">
<h1 style="font-size:24px;line-height:1.3;color:#111827;margin:0 0 20px;">Redefinição de senha</h1>
<p style="margin:0 0 16px;">Olá!</p>
<p style="margin:0 0 24px;">Recebemos uma solicitação para redefinir a senha da sua conta no Omnia. Para criar uma nova senha, utilize o botão abaixo.</p>
<table role="presentation" cellspacing="0" cellpadding="0"><tr><td bgcolor="#4338ca" style="border-radius:8px;"><a href="${url}" style="display:inline-block;padding:14px 24px;color:#ffffff;background:#4338ca;border-radius:8px;font-weight:bold;font-size:16px;text-decoration:underline;">Redefinir minha senha</a></td></tr></table>
<p style="margin:24px 0 12px;">Este link é válido por <strong>30 minutos</strong> e só pode ser utilizado uma vez.</p>
<p style="margin:0 0 8px;">Se o botão não funcionar, copie e cole o endereço abaixo no navegador:</p>
<p style="margin:0 0 20px;word-break:break-all;overflow-wrap:anywhere;"><a href="${url}" style="color:#4338ca;text-decoration:underline;">${url}</a></p>
<p style="margin:0;">Se você não solicitou a redefinição, ignore este e-mail. Sua senha permanecerá a mesma.</p>
</td></tr><tr><td style="padding:20px 28px;border-top:1px solid #e5e7eb;color:#4b5563;font-size:14px;line-height:1.5;">Equipe Omnia<br>Mensagem automática. Não é necessário responder.</td></tr>
</table></td></tr></table></body></html>`;
}
