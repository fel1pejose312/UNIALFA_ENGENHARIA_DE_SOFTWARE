/* ════════════════════════════════════════════════════════════
   TradFácil — js/script.js
   Projeto de Fundamentos de Engenharia de Software

   Dependências externas (carregadas sob demanda):
   - Tesseract.js v5  →  OCR para leitura de tela
   - Google Gemini API →  tradução contextual por IA
   ════════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  /* ══════════════════════════════════
     1. CONFIGURAÇÃO DA API GEMINI
  ══════════════════════════════════ */

  // Modelo gratuito do Gemini (15 req/min · 1.500 req/dia)
  const GEMINI_MODEL = 'gemini-2.0-flash';

  // Monta a URL com a chave de API
  function geminiUrl(apiKey) {
    return `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;
  }

  // Chave salva no navegador (localStorage)
  let userKey = localStorage.getItem('tradfacil_key') || '';


  /* ══════════════════════════════════
     2. DESCRIÇÃO DOS MODOS DE TRADUÇÃO
  ══════════════════════════════════ */

  const MODOS = {
    academico: {
      label: 'Acadêmico',
      prompt: 'Acadêmico: use linguagem formal, terminologia científica precisa, estrutura argumentativa clara e impessoalidade. Adequado para TCC, artigos, dissertações, relatórios técnicos e produções universitárias.'
    },
    literario: {
      label: 'Literário',
      prompt: 'Literário: preserve metáforas, imagens poéticas, figuras de linguagem, ritmo, voz narrativa e estilo do autor. Priorize a expressividade e fluidez sobre a literalidade.'
    },
    informal: {
      label: 'Informal',
      prompt: 'Informal: use linguagem coloquial, contrações, gírias adequadas e tom descontraído. Como uma conversa entre amigos ou mensagem de texto.'
    },
    tecnico: {
      label: 'Técnico',
      prompt: 'Técnico: seja preciso, direto e utilize terminologia específica da área. Evite ambiguidades. Para manuais, documentações, especificações e conteúdo de engenharia.'
    },
    juridico: {
      label: 'Jurídico',
      prompt: 'Jurídico: use terminologia legal formal adequada, preserve termos técnicos do direito e mantenha a precisão exigida em contratos, petições e documentos legais.'
    },
    negocios: {
      label: 'Negócios',
      prompt: 'Negócios: tom profissional mas acessível, objetivo e claro. Para e-mails corporativos, relatórios executivos, apresentações e comunicações institucionais.'
    },
    formal: {
      label: 'Formal',
      prompt: 'Formal: linguagem cerimoniosa e respeitosa, com vocabulário elevado. Para correspondências oficiais, discursos, documentos institucionais e comunicações diplomáticas.'
    }
  };


  /* ══════════════════════════════════
     3. REFERÊNCIAS AOS ELEMENTOS HTML
  ══════════════════════════════════ */

  const $ = id => document.getElementById(id);

  const srcLang        = $('srcLang');
  const tgtLang        = $('tgtLang');
  const srcText        = $('srcText');
  const output         = $('output');
  const charCount      = $('charCount');
  const outCount       = $('outCount');
  const modeFootTag    = $('modeFootTag');
  const translateBtn   = $('translateBtn');
  const screenBtn      = $('screenBtn');
  const swapBtn        = $('swapBtn');
  const clearBtn       = $('clearBtn');
  const pasteBtn       = $('pasteBtn');
  const copyBtn        = $('copyBtn');
  const dlBtn          = $('dlBtn');
  const settingsToggle = $('settingsToggle');
  const settingsPanel  = $('settingsPanel');
  const closeSettings  = $('closeSettings');
  const saveKeyBtn     = $('saveKey');
  const apiKeyInput    = $('apiKeyInput');
  const ocrBar         = $('ocrBar');
  const ocrMsg         = $('ocrMsg');
  const toast          = $('toast');

  // Conteúdo padrão do botão "Traduzir" (ícone + texto), usado para
  // restaurar o botão após o estado de carregamento
  const TRANSLATE_BTN_DEFAULT = translateBtn.innerHTML;

  // Estado da tradução
  let modoAtual = 'academico';
  let ocupado   = false;

  // Preenche o campo com a chave salva (se existir)
  if (userKey) apiKeyInput.value = userKey;


  /* ══════════════════════════════════
     4. NOTIFICAÇÃO TOAST
  ══════════════════════════════════ */

  let toastTimer;

  function mostrarToast(msg, duracao = 2800) {
    toast.textContent = msg;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), duracao);
  }


  /* ══════════════════════════════════
     5. CONTADOR DE CARACTERES
  ══════════════════════════════════ */

  srcText.addEventListener('input', () => {
    const n = srcText.value.length;
    charCount.textContent = `${n.toLocaleString('pt-BR')} / 5.000 caracteres`;
    charCount.style.color = n > 4500 ? 'var(--danger)' : '';
  });


  /* ══════════════════════════════════
     6. SELEÇÃO DE MODO
  ══════════════════════════════════ */

  document.querySelectorAll('.mode').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.mode').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      modoAtual = btn.dataset.mode;
      modeFootTag.textContent = MODOS[modoAtual].label;
    });
  });


  /* ══════════════════════════════════
     7. INVERTER IDIOMAS
  ══════════════════════════════════ */

  swapBtn.addEventListener('click', () => {
    const origem  = srcLang.value;
    const destino = tgtLang.value;
    srcLang.value = destino;
    tgtLang.value = origem;

    // Se já houver tradução, move para o campo de origem
    const traducaoAtual = output.dataset.text;
    if (traducaoAtual) {
      srcText.value = traducaoAtual;
      srcText.dispatchEvent(new Event('input'));
      output.textContent    = 'A tradução adaptada aparecerá aqui...';
      output.className      = 'out-body placeholder';
      output.dataset.text   = '';
      outCount.textContent  = '';
    }
  });


  /* ══════════════════════════════════
     8. LIMPAR TEXTO
  ══════════════════════════════════ */

  clearBtn.addEventListener('click', () => {
    srcText.value = '';
    srcText.dispatchEvent(new Event('input'));
    srcText.focus();
  });


  /* ══════════════════════════════════
     9. COLAR DA ÁREA DE TRANSFERÊNCIA
  ══════════════════════════════════ */

  pasteBtn.addEventListener('click', async () => {
    try {
      const texto = await navigator.clipboard.readText();
      srcText.value = texto;
      srcText.dispatchEvent(new Event('input'));
      mostrarToast('Texto colado');
    } catch {
      mostrarToast('Permissão de área de transferência negada');
    }
  });


  /* ══════════════════════════════════
     10. COPIAR TRADUÇÃO
  ══════════════════════════════════ */

  copyBtn.addEventListener('click', async () => {
    const texto = output.dataset.text;
    if (!texto) { mostrarToast('Sem tradução para copiar'); return; }
    try {
      await navigator.clipboard.writeText(texto);
      mostrarToast('Tradução copiada');
    } catch {
      mostrarToast('Não foi possível copiar');
    }
  });


  /* ══════════════════════════════════
     11. BAIXAR TRADUÇÃO COMO .TXT
  ══════════════════════════════════ */

  dlBtn.addEventListener('click', () => {
    const texto = output.dataset.text;
    if (!texto) { mostrarToast('Sem tradução para baixar'); return; }

    const blob = new Blob([texto], { type: 'text/plain;charset=utf-8' });
    const url  = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href     = url;
    link.download = `traducao-${modoAtual}.txt`;
    link.click();
    URL.revokeObjectURL(url);
    mostrarToast('Arquivo baixado');
  });


  /* ══════════════════════════════════
     12. PAINEL DE CONFIGURAÇÕES
  ══════════════════════════════════ */

  settingsToggle.addEventListener('click', () => {
    settingsPanel.hidden = !settingsPanel.hidden;
  });

  closeSettings.addEventListener('click', () => {
    settingsPanel.hidden = true;
  });

  saveKeyBtn.addEventListener('click', () => {
    userKey = apiKeyInput.value.trim();

    if (userKey) {
      localStorage.setItem('tradfacil_key', userKey);
      mostrarToast('Chave salva. Pronto para traduzir.');
    } else {
      localStorage.removeItem('tradfacil_key');
      mostrarToast('Chave removida');
    }

    settingsPanel.hidden = true;
  });


  /* ══════════════════════════════════
     13. CHAMADA À API DO GEMINI
  ══════════════════════════════════ */

  async function chamarGemini(systemPrompt, mensagem, chave) {
    const resposta = await fetch(geminiUrl(chave), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        // Instrução de sistema (define o comportamento do modelo)
        systemInstruction: {
          parts: [{ text: systemPrompt }]
        },
        // Mensagem do usuário
        contents: [
          { role: 'user', parts: [{ text: mensagem }] }
        ],
        // Parâmetros de geração
        generationConfig: {
          maxOutputTokens: 2048,
          temperature: 0.3   // Mais baixo = mais fiel e consistente
        }
      })
    });

    if (!resposta.ok) {
      const erro = await resposta.json().catch(() => ({}));
      throw new Error(erro.error?.message || `Erro HTTP ${resposta.status}`);
    }

    const dados = await resposta.json();

    if (dados.error) throw new Error(dados.error.message);

    // Extrai o texto da resposta
    return dados.candidates?.[0]?.content?.parts?.[0]?.text || '';
  }


  /* ══════════════════════════════════
     14. FUNÇÃO PRINCIPAL DE TRADUÇÃO
  ══════════════════════════════════ */

  async function traduzir() {
    const texto = srcText.value.trim();

    if (!texto) {
      mostrarToast('Digite um texto primeiro');
      srcText.focus();
      return;
    }

    if (!userKey) {
      settingsPanel.hidden = false;
      mostrarToast('Configure sua chave da API Gemini primeiro', 4000);
      apiKeyInput.focus();
      return;
    }

    if (ocupado) return;
    ocupado = true;

    // Estado de carregamento
    translateBtn.disabled = true;
    translateBtn.innerHTML = '<div class="dots"><span></span><span></span><span></span></div> Traduzindo';
    output.textContent    = 'Adaptando o texto...';
    output.className      = 'out-body placeholder';
    output.dataset.text   = '';
    outCount.textContent  = '';

    // Monta os prompts
    const modo       = MODOS[modoAtual];
    const origemStr  = srcLang.value;
    const destinoStr = tgtLang.value;

    const systemPrompt = `Você é TradFácil, especialista em tradução adaptativa inteligente.

Sua missão: traduzir textos adaptando completamente o estilo, tom e registro para o contexto especificado — não tradução literal, mas adaptação natural e fluida.

ESTILO ATUAL: ${modo.prompt}

REGRAS ESSENCIAIS:
• Retorne SOMENTE o texto traduzido — sem explicações, notas, aspas ou comentários adicionais
• O texto deve soar como se tivesse sido escrito originalmente no idioma de destino
• Adapte expressões idiomáticas e referências culturais de forma natural
• Se os idiomas de origem e destino forem iguais, adapte apenas o estilo para o modo pedido`;

    const mensagem = `Idioma de origem: ${origemStr}
Idioma de destino: ${destinoStr}

Texto para traduzir:

${texto}`;

    try {
      const resultado = await chamarGemini(systemPrompt, mensagem, userKey);

      output.textContent    = resultado;
      output.className      = 'out-body';
      output.dataset.text   = resultado;
      outCount.textContent  = `${resultado.length.toLocaleString('pt-BR')} chars`;
      mostrarToast('Tradução concluída');

    } catch (erro) {
      output.textContent  = `Erro: ${erro.message}`;
      output.className    = 'out-body placeholder';
      mostrarToast(`Erro: ${erro.message}`, 5000);
      console.error('[TradFácil] Erro na tradução:', erro);

    } finally {
      ocupado = false;
      translateBtn.disabled = false;
      translateBtn.innerHTML = TRANSLATE_BTN_DEFAULT;
    }
  }

  // Clique no botão
  translateBtn.addEventListener('click', traduzir);

  // Atalho Ctrl+Enter
  srcText.addEventListener('keydown', e => {
    if (e.ctrlKey && e.key === 'Enter') traduzir();
  });


  /* ══════════════════════════════════
     15. LEITURA DE TELA (OCR)
  ══════════════════════════════════ */

  screenBtn.addEventListener('click', async () => {

    // Verifica suporte do navegador
    if (!navigator.mediaDevices?.getDisplayMedia) {
      mostrarToast('Use Chrome ou Edge para a função Ler Tela', 4000);
      return;
    }

    ocrBar.classList.add('show');
    ocrMsg.textContent = 'Aguardando permissão de tela...';

    try {
      // 1. Solicita captura de tela
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      ocrMsg.textContent = 'Capturando imagem da tela...';

      // 2. Cria um elemento de vídeo temporário para capturar o frame
      const video = document.createElement('video');
      video.srcObject = stream;
      video.muted     = true;
      await new Promise(resolve => { video.onloadedmetadata = resolve; });
      video.play();
      await new Promise(resolve => setTimeout(resolve, 600)); // aguarda estabilizar

      // 3. Desenha o frame num canvas
      const canvas   = document.createElement('canvas');
      canvas.width   = video.videoWidth;
      canvas.height  = video.videoHeight;
      canvas.getContext('2d').drawImage(video, 0, 0);
      stream.getTracks().forEach(track => track.stop()); // para a captura

      // 4. Carrega o Tesseract.js (apenas na primeira vez)
      ocrMsg.textContent = 'Carregando motor OCR (só na 1ª vez demora um pouco)...';
      if (!window.Tesseract) {
        await new Promise((resolve, reject) => {
          const script   = document.createElement('script');
          script.src     = 'https://cdnjs.cloudflare.com/ajax/libs/tesseract.js/5.0.4/tesseract.min.js';
          script.onload  = resolve;
          script.onerror = reject;
          document.head.appendChild(script);
        });
      }

      // 5. Executa o reconhecimento de texto (suporta PT e EN)
      ocrMsg.textContent = 'Reconhecendo texto... 0%';
      const { data: { text } } = await Tesseract.recognize(canvas, 'por+eng', {
        logger: m => {
          if (m.status === 'recognizing text') {
            ocrMsg.textContent = `Reconhecendo texto... ${Math.round(m.progress * 100)}%`;
          }
        }
      });

      // 6. Preenche o campo de origem com o texto capturado
      const textoLimpo = text.trim();
      if (textoLimpo) {
        srcText.value = textoLimpo;
        srcText.dispatchEvent(new Event('input'));
        const linhas = textoLimpo.split('\n').filter(l => l.trim()).length;
        mostrarToast(`${linhas} linha(s) capturada(s). Clique em Traduzir.`);
      } else {
        mostrarToast('Nenhum texto reconhecido. Tente uma área com mais texto.');
      }

    } catch (erro) {
      // Tratamento de erros específicos
      const mensagensErro = {
        NotAllowedError:  'Permissão de tela negada pelo navegador',
        NotSupportedError:'Captura de tela não suportada neste ambiente',
        AbortError:       'Captura de tela cancelada'
      };
      const msg = mensagensErro[erro.name] || `Erro: ${erro.message}`;
      mostrarToast(msg, 4000);
      console.error('[TradFácil] Erro no OCR:', erro);

    } finally {
      ocrBar.classList.remove('show');
    }
  });

})();