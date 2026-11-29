
import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { LayoutAcesso, useTitulo } from "../../components/Layouts.jsx";
import { Campo, CampoSenha, Mensagem } from "../../components/Campos.jsx";
import { api } from "../../api/client.js";

export function EsqueciSenha() {
  useTitulo("Esqueci minha senha");

  const [email, setEmail] = useState("");
  const [erro, setErro] = useState("");
  const [enviado, setEnviado] = useState(false);
  const [carregando, setCarregando] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    setErro("");

    const emailNormalizado = email.trim().toLowerCase();

    if (!/^\S+@\S+\.\S+$/.test(emailNormalizado)) {
      setErro("Informe um e-mail válido.");
      return;
    }

    setCarregando(true);

    try {
      await api("/auth/password/forgot", {
        method: "POST",
        body: { email: emailNormalizado },
        auth: false,
      });

      setEnviado(true);
    } catch (error) {
      setErro(error.message || "Não foi possível solicitar a recuperação.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <LayoutAcesso classe="senha">
      <h1>Esqueci minha senha</h1>
      <p className="subtitulo">
        Informe o e-mail da sua conta para recuperar o acesso.
      </p>

      {enviado ? (
        <>
          <Mensagem tipo="info">
            Se o e-mail estiver cadastrado, você receberá um link para
            redefinir sua senha. Verifique também a caixa de spam.
          </Mensagem>
          <hr />
          <p className="opcao-cadastro">
            <Link to="/login">Voltar para entrar</Link>
          </p>
        </>
      ) : (
        <>
          <form onSubmit={enviar} noValidate>
            <Campo
              id="email"
              rotulo="E-mail"
              icone="email.svg"
              type="email"
              placeholder="seu@email.com"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              erro={erro}
            />

            <button
              type="submit"
              className="botao-principal"
              disabled={carregando}
            >
              {carregando ? "Enviando..." : "Recuperar senha"}
            </button>
          </form>

          <hr />
          <p className="opcao-cadastro">
            Lembrou sua senha? <Link to="/login">Voltar para entrar</Link>
          </p>
        </>
      )}
    </LayoutAcesso>
  );
}

export function RedefinirSenha() {
  useTitulo("Redefinir senha");

  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";

  const [senha, setSenha] = useState("");
  const [confirmar, setConfirmar] = useState("");
  const [erro, setErro] = useState("");
  const [sucesso, setSucesso] = useState(false);
  const [carregando, setCarregando] = useState(false);

  const tokenValido = /^[A-Za-z0-9_-]{43}$/.test(token);

  async function enviar(e) {
    e.preventDefault();
    setErro("");

    if (!tokenValido) {
      setErro("Link de redefinição inválido ou expirado.");
      return;
    }

    if (senha.length < 8) {
      setErro("A nova senha precisa ter pelo menos 8 caracteres.");
      return;
    }

    if (new TextEncoder().encode(senha).length > 72) {
      setErro("A senha não pode ultrapassar 72 bytes.");
      return;
    }

    if (senha !== confirmar) {
      setErro("As senhas não coincidem.");
      return;
    }

    setCarregando(true);

    try {
      await api("/auth/password/reset", {
        method: "POST",
        body: {
          token,
          newPassword: senha,
        },
        auth: false,
      });

      setSucesso(true);
      setSenha("");
      setConfirmar("");
    } catch (error) {
      setErro(error.message || "Não foi possível redefinir sua senha.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <LayoutAcesso classe="senha">
      <h1>Redefinir senha</h1>

      {sucesso ? (
        <>
          <Mensagem tipo="info">
            Sua senha foi alterada com sucesso! Agora você já pode entrar
            na plataforma utilizando sua nova senha.
          </Mensagem>

          <Link to="/login" className="botao-principal">
            Ir para o login
          </Link>
        </>
      ) : !tokenValido ? (
        <>
          <Mensagem tipo="info">
            Link de redefinição inválido ou expirado.
            Solicite um novo e-mail de recuperação.
          </Mensagem>

          <Link to="/esqueci-senha">Solicitar novo link</Link>
        </>
      ) : (
        <form onSubmit={enviar} noValidate>
          <CampoSenha
            id="nova-senha"
            rotulo="Nova senha"
            placeholder="Sua nova senha"
            autoComplete="new-password"
            value={senha}
            onChange={(e) => setSenha(e.target.value)}
          />

          <CampoSenha
            id="confirmar-senha"
            rotulo="Confirmar senha"
            placeholder="Repita sua nova senha"
            autoComplete="new-password"
            value={confirmar}
            onChange={(e) => setConfirmar(e.target.value)}
          />

          {erro && <Mensagem>{erro}</Mensagem>}

          <button
            type="submit"
            className="botao-principal"
            disabled={carregando}
          >
            {carregando ? "Redefinindo..." : "Redefinir senha"}
          </button>
        </form>
      )}

      <hr />

      <p className="opcao-cadastro">
        <Link to="/login">Voltar para entrar</Link>
      </p>
    </LayoutAcesso>
  );
}
