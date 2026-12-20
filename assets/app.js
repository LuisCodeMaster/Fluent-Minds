/* ==========================================================================
   FluentMinds — interações
   ========================================================================== */

(function () {
  "use strict";

  /* ----------------------------------------------------------------------
     Ano automático no rodapé
     ---------------------------------------------------------------------- */

  var anoAtual = String(new Date().getFullYear());

  document.querySelectorAll("[data-current-year]").forEach(function (element) {
    element.textContent = anoAtual;
  });

  /* ----------------------------------------------------------------------
     Perfil: preenche nome, contato, formação e foto em todas as páginas
     Valores editáveis em assets/perfil.js
     ---------------------------------------------------------------------- */

  var perfil = window.PERFIL;

  if (perfil) {
    function calcularIniciais(nome) {
      return String(nome || "")
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map(function (palavra) {
          return palavra.charAt(0);
        })
        .join("")
        .toUpperCase();
    }

    document.querySelectorAll("[data-perfil]").forEach(function (element) {
      var chave = element.getAttribute("data-perfil");

      if (chave === "iniciais") {
        element.textContent = perfil.iniciais || calcularIniciais(perfil.nome);
      } else if (perfil[chave]) {
        element.textContent = String(perfil[chave]).trim();
      }
    });

    document.querySelectorAll("[data-perfil-ano]").forEach(function (element) {
      element.textContent = perfil.anoFormacao ? " em " + String(perfil.anoFormacao).trim() : "";
    });

    /* Mostra contatos e redes sociais somente quando estiverem preenchidos.
       No HTML eles começam com o atributo hidden. */
    document.querySelectorAll("[data-perfil-optional]").forEach(function (element) {
      var chave = element.getAttribute("data-perfil-optional");
      element.hidden = !perfil[chave];
    });

    document.querySelectorAll("[data-perfil-href]").forEach(function (element) {
      var chave = element.getAttribute("data-perfil-href");

      if (chave === "email" && perfil.email) {
        element.href = "mailto:" + perfil.email;
      } else if (chave === "whatsapp" && perfil.whatsappNumero) {
        element.href = "https://wa.me/" + String(perfil.whatsappNumero).replace(/\D/g, "");
      } else if ((chave === "instagram" || chave === "youtube") && perfil[chave]) {
        element.href = perfil[chave];
      }
    });

    document.querySelectorAll("[data-perfil-src]").forEach(function (element) {
      var chave = element.getAttribute("data-perfil-src");
      if (perfil[chave]) {
        element.src = perfil[chave];
      }
    });

    document.querySelectorAll("[data-perfil-alt]").forEach(function (element) {
      var chave = element.getAttribute("data-perfil-alt");
      if (perfil[chave]) {
        element.alt = "Foto de " + String(perfil[chave]).trim();
      }
    });

    /* Foto automática: se o perfil ainda usa o placeholder, procura
       assets/image/professor.jpg (ou .png/.webp) e usa assim que existir. */
    var usaPlaceholder =
      !perfil.foto || /professor-placeholder\.(svg|png|jpe?g|webp)$/i.test(perfil.foto);

    if (usaPlaceholder) {
      var extensoes = ["jpg", "png", "webp"];
      var fotos = document.querySelectorAll("[data-perfil-src]");

      (function tentar(i) {
        if (i >= extensoes.length) return;

        var caminho = "assets/image/professor." + extensoes[i];
        var teste = new Image();

        teste.onload = function () {
          fotos.forEach(function (imagem) {
            imagem.src = caminho;
          });
        };
        teste.onerror = function () {
          tentar(i + 1);
        };
        teste.src = caminho;
      })(0);
    }
  }

  /* ----------------------------------------------------------------------
     Header: fundo ao rolar + menu mobile
     ---------------------------------------------------------------------- */

  var header = document.getElementById("siteHeader");
  var navToggle = document.getElementById("navToggle");
  var nav = document.getElementById("primaryNav");

  function onScroll() {
    if (header) {
      header.classList.toggle("is-scrolled", window.scrollY > 12);
    }
  }

  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  function closeMenu(returnFocus) {
    if (!header || !navToggle) return;

    header.classList.remove("is-open");
    navToggle.setAttribute("aria-expanded", "false");
    navToggle.setAttribute("aria-label", "Abrir menu");
    document.body.classList.remove("nav-open");

    if (returnFocus) {
      navToggle.focus();
    }
  }

  if (navToggle && header) {
    navToggle.addEventListener("click", function () {
      var open = !header.classList.contains("is-open");

      header.classList.toggle("is-open", open);
      navToggle.setAttribute("aria-expanded", String(open));
      navToggle.setAttribute("aria-label", open ? "Fechar menu" : "Abrir menu");
      document.body.classList.toggle("nav-open", open);
    });

    if (nav) {
      nav.addEventListener("click", function (event) {
        if (event.target.closest("a")) {
          closeMenu(false);
        }
      });
    }

    document.addEventListener("click", function (event) {
      if (header.classList.contains("is-open") && !header.contains(event.target)) {
        closeMenu(false);
      }
    });

    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape" && header.classList.contains("is-open")) {
        closeMenu(true);
      }
    });

    window.addEventListener("resize", function () {
      if (window.innerWidth > 900 && header.classList.contains("is-open")) {
        closeMenu(false);
      }
    });
  }

  /* ----------------------------------------------------------------------
     Navegação: destaca a seção visível no menu principal
     ---------------------------------------------------------------------- */

  var navSections = [];

  if (nav) {
    Array.prototype.forEach.call(nav.querySelectorAll('a[href^="#"]'), function (link) {
      var section = document.getElementById(link.getAttribute("href").slice(1));

      if (section) {
        navSections.push({ link: link, section: section });
      }
    });
  }

  var activeNavSection = null;

  function updateNavSpy() {
    if (!navSections.length) return;

    var offset = (header ? header.offsetHeight : 0) + 96;
    var current = null;

    navSections.forEach(function (item) {
      if (item.section.getBoundingClientRect().top <= offset) {
        current = item;
      }
    });

    if (current === activeNavSection) return;
    activeNavSection = current;

    navSections.forEach(function (item) {
      var isActive = item === current;

      item.link.classList.toggle("is-active", isActive);

      if (isActive) {
        item.link.setAttribute("aria-current", "location");
      } else {
        item.link.removeAttribute("aria-current");
      }
    });
  }

  var navSpyTicking = false;

  function requestNavSpy() {
    if (navSpyTicking) return;
    navSpyTicking = true;

    window.requestAnimationFrame(function () {
      navSpyTicking = false;
      updateNavSpy();
    });
  }

  if (navSections.length) {
    window.addEventListener("scroll", requestNavSpy, { passive: true });
    window.addEventListener("resize", requestNavSpy);
    updateNavSpy();
  }

  /* ----------------------------------------------------------------------
     Utilidades de movimento e avisos
     ---------------------------------------------------------------------- */

  function prefersReducedMotion() {
    return (
      window.matchMedia &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  var toastTimer = null;

  function showToast(message) {
    var existing = document.querySelector(".toast");

    if (existing) {
      existing.remove();
    }

    var toast = document.createElement("div");
    toast.className = "toast";
    toast.setAttribute("role", "status");
    toast.setAttribute("aria-live", "polite");
    toast.textContent = message;
    document.body.appendChild(toast);

    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toast.remove();
    }, 3000);
  }

  /* ----------------------------------------------------------------------
     Áudio (Web Speech API)
     ---------------------------------------------------------------------- */

  var canSpeak = "speechSynthesis" in window && "SpeechSynthesisUtterance" in window;
  var synth = canSpeak ? window.speechSynthesis : null;
  var voices = [];
  var activeSpeakButton = null;
  var speakWatchdog = null;

  function loadVoices() {
    if (synth) {
      voices = synth.getVoices();
    }
  }

  if (synth) {
    loadVoices();

    if (typeof synth.addEventListener === "function") {
      synth.addEventListener("voiceschanged", loadVoices);
    } else {
      synth.onvoiceschanged = loadVoices;
    }
  }

  function resetSpeakButton() {
    if (speakWatchdog) {
      window.clearTimeout(speakWatchdog);
      speakWatchdog = null;
    }

    if (!activeSpeakButton) return;

    activeSpeakButton.classList.remove("is-speaking");
    activeSpeakButton.setAttribute(
      "aria-label",
      activeSpeakButton.getAttribute("data-label") || "Ouvir pronúncia"
    );
    activeSpeakButton = null;
  }

  function speak(text, button) {
    if(window.fmVoiceEnabled)return fmVoice.play(text,button,function(){browserSpeak(text,button);});
    browserSpeak(text,button);
  }
  function browserSpeak(text,button){
    if (!synth) {
      showToast("Seu navegador não suporta áudio. Tente Chrome, Edge ou Safari.");
      return;
    }

    if (!text) return;

    if (button && button === activeSpeakButton) {
      synth.cancel();
      resetSpeakButton();
      return;
    }

    synth.cancel();
    resetSpeakButton();
    loadVoices();

    var utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = 0.9;

    var preferred =
      voices.find(function (voice) {
        return /en[-_]US/i.test(voice.lang);
      }) ||
      voices.find(function (voice) {
        return /^en/i.test(voice.lang);
      });

    if (preferred) {
      utterance.voice = preferred;
    }

    if (button) {
      activeSpeakButton = button;
      button.classList.add("is-speaking");
      button.setAttribute("aria-label", "Parar áudio de " + text);

      speakWatchdog = window.setTimeout(function () {
        if (activeSpeakButton === button) {
          synth.cancel();
          resetSpeakButton();
        }
      }, 15000);
    }

    utterance.onend = function () {
      if (button && activeSpeakButton === button) {
        resetSpeakButton();
      }
    };

    utterance.onerror = function (event) {
      if (button && activeSpeakButton !== button) return;

      var reason = event && event.error;
      resetSpeakButton();

      if (reason !== "canceled" && reason !== "interrupted") {
        showToast("Não consegui reproduzir o áudio. Tente Chrome, Edge ou Safari.");
      }
    };

    synth.speak(utterance);
  }

  window.addEventListener("pagehide", function () {
    if (synth) synth.cancel();
  });

  Array.prototype.forEach.call(document.querySelectorAll(".speak-btn"), function (button) {
    button.setAttribute("data-label", button.getAttribute("aria-label") || "Ouvir pronúncia");
    button.addEventListener("click", function () {
      speak(button.getAttribute("data-say") || "", button);
    });
  });

  /* ----------------------------------------------------------------------
     Flashcards
     ---------------------------------------------------------------------- */

  Array.prototype.forEach.call(document.querySelectorAll(".flashcard"), function (card) {
    var termElement = card.querySelector(".flash-front strong");
    var translationElement = card.querySelector(".flash-back .translation");
    var frontFace = card.querySelector(".flash-front");
    var backFace = card.querySelector(".flash-back");
    var term = termElement ? termElement.textContent.trim() : "";
    var translation = translationElement ? translationElement.textContent.trim() : "";

    function setFaces(flipped) {
      if (frontFace) frontFace.setAttribute("aria-hidden", String(flipped));
      if (backFace) backFace.setAttribute("aria-hidden", String(!flipped));
    }

    setFaces(false);

    card.addEventListener("click", function () {
      var flipped = card.getAttribute("aria-pressed") === "true";

      card.setAttribute("aria-pressed", String(!flipped));
      card.setAttribute(
        "aria-label",
        flipped
          ? "Virar cartão: " + term
          : "Virar cartão de volta: " + term + (translation ? ". Significado: " + translation : "")
      );
      setFaces(!flipped);
    });
  });

  /* ----------------------------------------------------------------------
     Sumário com destaque da seção atual
     ---------------------------------------------------------------------- */

  var outlineLinks = document.querySelectorAll(".lesson-outline nav a");

  if (outlineLinks.length && "IntersectionObserver" in window) {
    var linkById = {};
    outlineLinks.forEach(function (link) {
      var id = link.getAttribute("href").replace("#", "");
      linkById[id] = link;
    });

    var sectionObserver = new IntersectionObserver(
      function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            outlineLinks.forEach(function (link) {
              link.classList.remove("is-active");
              link.removeAttribute("aria-current");
            });
            var active = linkById[entry.target.id];
            if (active) {
              active.classList.add("is-active");
              active.setAttribute("aria-current", "location");
            }
          }
        });
      },
      { rootMargin: "-25% 0px -60% 0px" }
    );

    document.querySelectorAll(".lesson-content .lesson-block[id]").forEach(function (block) {
      sectionObserver.observe(block);
    });
  }

  /* ----------------------------------------------------------------------
     Quiz
     ---------------------------------------------------------------------- */

  var quizForm = document.getElementById("quizForm");
  var quizQuestionsEl = document.getElementById("quizQuestions");
  var quizResult = document.getElementById("quizResult");
  var quizReset = document.getElementById("quizReset");
  var quizProgress = document.getElementById("quizProgress");
  var quizHint = document.getElementById("quizHint");

  var quiz = [
    {
      prompt: "I ___ never been to Japan.",
      options: ["have", "has", "am", "did"],
      answer: 0,
      explanation:
        "Com <strong>I</strong> usamos <strong>have</strong>. E “never” indica experiência de vida — sem uma data específica."
    },
    {
      prompt: "She ___ finished the report.",
      options: ["have", "has", "is", "did"],
      answer: 1,
      explanation:
        "Na terceira pessoa do singular (he / she / it), o auxiliar é <strong>has</strong>."
    },
    {
      prompt: "We ___ each other for ten years.",
      options: ["know", "knew", "have known", "are knowing"],
      answer: 2,
      explanation:
        "A situação começou no passado e continua até agora. Com <strong>for + período</strong>, usamos o Present Perfect: have known."
    },
    {
      prompt: "They ___ to Rio last summer.",
      options: ["have gone", "went", "have been", "go"],
      answer: 1,
      explanation:
        "“Last summer” é um período concluído. Com tempo definido no passado, usamos o <strong>Simple Past</strong>: went."
    },
    {
      prompt: "___ you ever eaten sushi?",
      options: ["Have", "Has", "Did", "Were"],
      answer: 0,
      explanation:
        "Pergunta sobre experiência de vida com <strong>ever</strong>: auxiliar <strong>Have</strong> + sujeito + particípio (eaten)."
    }
  ];

  function updateQuizProgress() {
    if (!quizProgress || !quizQuestionsEl) return;

    var answered = quizQuestionsEl.querySelectorAll('input[type="radio"]:checked').length;
    var total = quiz.length;

    quizProgress.textContent = answered + " de " + total + " respondidas";
  }

  function renderQuiz() {
    if (!quizQuestionsEl) return;

    quizQuestionsEl.innerHTML = "";

    quiz.forEach(function (item, questionIndex) {
      var fieldset = document.createElement("fieldset");
      fieldset.className = "question";

      var legend = document.createElement("legend");
      legend.lang = "en";
      legend.textContent = questionIndex + 1 + ". " + item.prompt;
      fieldset.appendChild(legend);

      var optionsWrap = document.createElement("div");
      optionsWrap.className = "options";

      item.options.forEach(function (option, optionIndex) {
        var label = document.createElement("label");
        label.className = "option";

        var input = document.createElement("input");
        input.type = "radio";
        input.name = "q" + (questionIndex + 1);
        input.value = String(optionIndex);

        var text = document.createElement("span");
        text.lang = "en";
        text.textContent = option;

        label.appendChild(input);
        label.appendChild(text);
        optionsWrap.appendChild(label);
      });

      fieldset.appendChild(optionsWrap);

      var explanation = document.createElement("p");
      explanation.className = "explanation";
      explanation.innerHTML = item.explanation;
      fieldset.appendChild(explanation);

      quizQuestionsEl.appendChild(fieldset);
    });

    updateQuizProgress();
  }

  if (quizForm && quizQuestionsEl) {
    renderQuiz();

    var submitButton = quizForm.querySelector('button[type="submit"]');
    var defaultSubmitText = submitButton ? submitButton.textContent : "Corrigir respostas";

    quizQuestionsEl.addEventListener("change", function (event) {
      var fieldset = event.target.closest(".question");

      if (fieldset) {
        fieldset.classList.remove("is-missing");
      }
      if (quizHint) {
        quizHint.hidden = true;
      }

      updateQuizProgress();
    });

    quizForm.addEventListener("submit", function (event) {
      event.preventDefault();

      var fieldsets = quizQuestionsEl.querySelectorAll(".question");
      var unanswered = [];

      quiz.forEach(function (item, index) {
        var fieldset = fieldsets[index];
        if (!fieldset) return;

        if (!fieldset.querySelector("input:checked")) {
          fieldset.classList.add("is-missing");
          unanswered.push(fieldset);
        } else {
          fieldset.classList.remove("is-missing");
        }
      });

      if (unanswered.length) {
        if (quizHint) {
          quizHint.textContent =
            "Responda todas as perguntas para ver o resultado. Falta" +
            (unanswered.length === 1 ? " 1." : "m " + unanswered.length + ".");
          quizHint.hidden = false;
        }

        var firstInput = unanswered[0].querySelector('input[type="radio"]');
        if (firstInput) {
          firstInput.focus({ preventScroll: true });
        }
        unanswered[0].scrollIntoView({
          behavior: prefersReducedMotion() ? "auto" : "smooth",
          block: "center"
        });
        return;
      }

      if (quizHint) {
        quizHint.hidden = true;
      }

      var score = 0;

      quiz.forEach(function (item, index) {
        var fieldset = fieldsets[index];
        if (!fieldset) return;

        var options = fieldset.querySelectorAll(".option input");
        var selected = fieldset.querySelector("input:checked");

        fieldset.classList.add("graded");

        options.forEach(function (input) {
          var optionIndex = Number(input.value);
          var label = input.closest(".option");

          label.classList.remove("is-correct", "is-wrong");

          if (optionIndex === item.answer) {
            label.classList.add("is-correct");
          } else if (selected && Number(selected.value) === optionIndex) {
            label.classList.add("is-wrong");
          }

          input.disabled = true;
        });

        if (selected && Number(selected.value) === item.answer) {
          score += 1;
        }
      });

      var total = quiz.length;
      var percent = Math.round((score / total) * 100);
      var message;
      var tone;

      if (score === total) {
        message = "Você acertou tudo! Faça uma pergunta com “Have you ever…?” e responda contando quando isso aconteceu.";
        tone = "good";
      } else if (score >= total - 1) {
        message = "Faltou só uma! Leia a explicação da questão que você errou e crie uma frase parecida sobre você.";
        tone = "good";
      } else if (score >= Math.ceil(total / 2)) {
        message = "Compare “I have been to Rio” com “I went to Rio last year”. Qual frase diz quando a viagem aconteceu?";
        tone = "mid";
      } else {
        message = "Comece pelo auxiliar: diga “I have finished” e depois “She has finished”. Repare no que muda e tente de novo.";
        tone = "low";
      }

      quizResult.className = "quiz-result " + tone;
      document.getElementById("quizScore").textContent = score + " de " + total + " corretas (" + percent + "%)";
      document.getElementById("quizAdvice").textContent = message;
      quizResult.hidden = false;
      recordScore("perfect", score, quizResult);
      quizResult.focus({ preventScroll: true });
      quizResult.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "nearest"
      });

      if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Respostas corrigidas";
        submitButton.style.opacity = "0.65";
        submitButton.style.cursor = "default";
      }
    });

    if (quizReset) {
      quizReset.addEventListener("click", function (event) {
        event.preventDefault();
        renderQuiz();
        quizResult.hidden = true;
        quizResult.className = "quiz-result";
        quizResult.querySelector(".save-status")?.remove();

        if (quizHint) {
          quizHint.hidden = true;
        }

        if (submitButton) {
          submitButton.disabled = false;
          submitButton.textContent = defaultSubmitText;
          submitButton.style.opacity = "";
          submitButton.style.cursor = "";
        }
      });
    }
  }

  /* ----------------------------------------------------------------------
     Teste de nível
     ---------------------------------------------------------------------- */

  var testApp = document.getElementById("testApp");

  if (testApp) {
    var testQuestions = [
      {
        level: "A1",
        prompt: "She ___ a teacher.",
        options: ["is", "are", "am", "be"],
        answer: 0,
        explanation: "O verbo to be para she é is."
      },
      {
        level: "A1",
        prompt: "I ___ coffee every morning.",
        options: ["drink", "drinks", "drinking", "drank"],
        answer: 0,
        explanation: "Com I no presente simples, o verbo fica na forma base: drink."
      },
      {
        level: "A1",
        prompt: "There ___ two books on the table.",
        options: ["is", "are", "be", "am"],
        answer: 1,
        explanation: "There are é usado com plural: two books."
      },
      {
        level: "A1",
        prompt: "___ you like pizza?",
        options: ["Do", "Does", "Are", "Is"],
        answer: 0,
        explanation: "Perguntas no presente simples com you usam Do."
      },
      {
        level: "A2",
        prompt: "We ___ to the beach last weekend.",
        options: ["go", "went", "have gone", "going"],
        answer: 1,
        explanation: "Last weekend é um tempo concluído: use o passado simples went."
      },
      {
        level: "A2",
        prompt: "She is ___ than her brother.",
        options: ["tall", "taller", "tallest", "more tall"],
        answer: 1,
        explanation: "O comparativo de tall é taller."
      },
      {
        level: "A2",
        prompt: "I ___ my keys. Can you help me find them?",
        options: ["lose", "lost", "have lost", "losing"],
        answer: 2,
        explanation: "A ação aconteceu e o resultado continua no presente: as chaves ainda estão perdidas. Por isso, have lost."
      },
      {
        level: "A2",
        prompt: "If it ___ tomorrow, we'll stay home.",
        options: ["rains", "will rain", "rained", "raining"],
        answer: 0,
        explanation: "First conditional: if + presente simples, will + verbo."
      },
      {
        level: "B1",
        prompt: "I've lived here ___ 2019.",
        options: ["for", "since", "from", "during"],
        answer: 1,
        explanation: "Since marca o ponto de início (2019). For seria usado com um período, como for five years."
      },
      {
        level: "B1",
        prompt: "The report ___ by the team yesterday.",
        options: ["wrote", "was written", "is writing", "has written"],
        answer: 1,
        explanation: "Passive voice no passado: was + written."
      },
      {
        level: "B1",
        prompt: "He asked me where I ___ from.",
        options: ["come", "came", "am coming", "have come"],
        answer: 1,
        explanation: "No reported speech, o verbo recua para o passado: he asked where I came from."
      },
      {
        level: "B1",
        prompt: "You ___ smoke here. It's forbidden.",
        options: ["mustn't", "don't have to", "shouldn't", "needn't"],
        answer: 0,
        explanation: "Mustn't expressa proibição. Don't have to e needn't indicam ausência de obrigação."
      },
      {
        level: "B2",
        prompt: "By the time we arrived, the film ___.",
        options: ["started", "has started", "had started", "was starting"],
        answer: 2,
        explanation: "Past perfect para a ação que aconteceu antes de outra no passado: had started."
      },
      {
        level: "B2",
        prompt: "I'd rather you ___ tell anyone.",
        options: ["don't", "didn't", "won't", "haven't"],
        answer: 1,
        explanation: "Would rather + sujeito + past simple: I'd rather you didn't tell anyone."
      },
      {
        level: "B2",
        prompt: "The new policy will ___ effect next month.",
        options: ["take", "make", "do", "have"],
        answer: 0,
        explanation: "A collocation correta é take effect."
      },
      {
        level: "B2",
        prompt: "Despite ___ hard, he didn't pass.",
        options: ["study", "studying", "he studied", "to study"],
        answer: 1,
        explanation: "Despite é seguido de gerúndio: despite studying."
      },
      {
        level: "C1",
        prompt: "Had I known about the delay, I ___ differently.",
        options: ["would act", "would have acted", "had acted", "will act"],
        answer: 1,
        explanation: "Third conditional invertido: Had I known..., I would have acted..."
      },
      {
        level: "C1",
        prompt: "The proposal is still ___ discussion.",
        options: ["in", "on", "under", "at"],
        answer: 2,
        explanation: "A expressão correta é under discussion."
      },
      {
        level: "C1",
        prompt: "She's not used to ___ so early.",
        options: ["get up", "getting up", "got up", "have got up"],
        answer: 1,
        explanation: "Be used to + gerúndio: she's not used to getting up so early."
      },
      {
        level: "C1",
        prompt: "No sooner ___ the door than the phone rang.",
        options: ["I had opened", "had I opened", "I opened", "did I open"],
        answer: 1,
        explanation: "Com no sooner no início da frase, há inversão: No sooner had I opened the door than..."
      }
    ];

    var testLevels = {
      A1: {
        title: "Iniciante",
        summary:
          "Você está começando: já reconhece estruturas básicas e consegue se apresentar com apoio.",
        meaning:
          "Seu ponto de partida é construir frases curtas com segurança, ampliar o vocabulário do dia a dia e ganhar confiança para falar.",
        next:
          "Complete em voz alta: “My name is…”, “I live in…” e “I like…”. Depois, tente se apresentar sem olhar.",
      },
      A2: {
        title: "Básico",
        summary:
          "Você se comunica em situações previsíveis e entende o essencial de conversas simples.",
        meaning:
          "Já usa presente e passado, mas precisa de mais automaticidade e vocabulário para sair do script.",
        next:
          "Conte o que fez ontem e o que vai fazer amanhã. Comece com “Yesterday I…” e “Tomorrow I’m going to…”.",
      },
      B1: {
        title: "Intermediário",
        summary:
          "Você se vira bem em viagens e situações conhecidas; o próximo salto é argumentar e falar com mais espontaneidade.",
        meaning:
          "Sua base está formada. O foco agora é fluidez, collocations, phrasal verbs e estruturas mais longas.",
        next:
          "Conte uma experiência com “I’ve been to…” e acrescente dois detalhes no passado: quando você foi e o que fez lá.",
      },
      B2: {
        title: "Intermediário alto",
        summary:
          "Você entende textos e conversas complexas e consegue defender ideias, com alguns pontos de precisão a lapidar.",
        meaning:
          "Você já tem repertório para discutir temas abstratos. O trabalho agora é nuance, naturalidade e confiança em alta pressão.",
        next:
          "Escolha um tema e defenda sua opinião por um minuto. Use “On the other hand…” para apresentar um contraponto.",
      },
      C1: {
        title: "Avançado",
        summary:
          "Você domina estruturas avançadas e se comunica com fluência em contextos profissionais e acadêmicos.",
        meaning:
          "Seu inglês já é espontâneo. O refinamento está em nuance, registro, sotaque e precisão em temas especializados.",
        next:
          "Resuma uma notícia em inglês duas vezes: primeiro para um amigo, depois para uma reunião. Observe como muda o grau de formalidade.",
      }
    };

    var testLevelKeys = ["A1", "A2", "B1", "B2", "C1"];
    var testIntro = document.getElementById("testIntro");
    var testQuiz = document.getElementById("testQuiz");
    var testResult = document.getElementById("testResult");
    var testForm = document.getElementById("testForm");
    var testStart = document.getElementById("testStart");
    var testBack = document.getElementById("testBack");
    var testNext = document.getElementById("testNext");
    var testRetry = document.getElementById("testRetry");
    var testOptions = document.getElementById("testOptions");
    var testPrompt = document.getElementById("testPrompt");
    var testCounter = document.getElementById("testCounter");
    var testPercent = document.getElementById("testPercent");
    var testProgress = document.getElementById("testProgress");
    var testProgressBar = document.getElementById("testProgressBar");
    var testHint = document.getElementById("testHint");
    var resultLevel = document.getElementById("resultLevel");
    var resultTitle = document.getElementById("resultTitle");
    var resultSummary = document.getElementById("resultSummary");
    var resultScore = document.getElementById("resultScore");
    var resultMeaning = document.getElementById("resultMeaning");
    var resultNext = document.getElementById("resultNext");
    var quickStart = document.getElementById("quickStart");
    var resultBreakdown = document.getElementById("resultBreakdown");
    var resultReviewList = document.getElementById("testReviewList");
    var testAnswers = [];
    var testIndex = 0;

    function showTestScreen(screen) {
      quickStart.textContent = screen === testResult ? "Ver resultado →" : "Continuar teste →";
      quickStart.nextElementSibling.hidden = true;
      [testIntro, testQuiz, testResult].forEach(function (element) {
        if (element) {
          element.hidden = element !== screen;
        }
      });
    }

    function focusTestOption() {
      var target =
        testOptions.querySelector('input[type="radio"]:checked') ||
        testOptions.querySelector('input[type="radio"]');

      if (target) {
        target.focus({ preventScroll: true });
      }
    }

    function renderTestQuestion() {
      var item = testQuestions[testIndex];
      var selected = testAnswers[testIndex];

      testPrompt.textContent = item.prompt;
      testOptions.innerHTML = "";

      item.options.forEach(function (option, optionIndex) {
        var label = document.createElement("label");
        label.className = "test-option" + (selected === optionIndex ? " is-selected" : "");
        label.lang = "en";

        var input = document.createElement("input");
        input.type = "radio";
        input.name = "testOption";
        input.value = String(optionIndex);
        input.checked = selected === optionIndex;

        var text = document.createElement("span");
        text.lang = "en";
        text.textContent = option;

        label.appendChild(input);
        label.appendChild(text);
        testOptions.appendChild(label);
      });

      var percent = Math.round(((testIndex + 1) / testQuestions.length) * 100);

      testCounter.textContent = "Pergunta " + (testIndex + 1) + " de " + testQuestions.length;
      testPercent.textContent = percent + "%";
      testProgressBar.style.width = percent + "%";
      testProgress.setAttribute("aria-valuenow", String(testIndex + 1));
      testProgress.setAttribute("aria-valuetext", "Pergunta " + (testIndex + 1) + " de " + testQuestions.length);
      testBack.disabled = testIndex === 0;
      testNext.textContent =
        testIndex === testQuestions.length - 1 ? "Ver meu resultado" : "Próxima →";
      testHint.hidden = true;
    }

    function scrollToTest() {
      testApp.scrollIntoView({
        behavior: prefersReducedMotion() ? "auto" : "smooth",
        block: "start"
      });
    }

    function startTest() {
      testAnswers = [];
      testIndex = 0;
      showTestScreen(testQuiz);
      renderTestQuestion();
      scrollToTest();
      focusTestOption();
    }

    function finishTest() {
      var score = 0;

      testQuestions.forEach(function (item, index) {
        if (testAnswers[index] === item.answer) {
          score += 1;
        }
      });

      var levelKey = testLevelForScore(score);
      var data = testLevels[levelKey];

      resultLevel.textContent = levelKey;
      resultTitle.textContent = data.title;
      resultSummary.textContent =
        data.summary +
        (score >= 19
          ? " Você chegou ao topo do teste; na conversa confirmamos se o C2 já está confortável."
          : "");
      resultScore.textContent =
        score +
        " de " +
        testQuestions.length +
        " acertos (" +
        Math.round((score / testQuestions.length) * 100) +
        "%)";
      resultMeaning.textContent = data.meaning;
      resultNext.textContent = data.next;
      var material = document.getElementById("levelMaterial");
      material.href = "media/" + levelKey + ".pdf";
      material.textContent = "Baixar aula " + levelKey + " (PDF)";
      recordScore("level20", score, resultScore);

      resultBreakdown.innerHTML = "";

      testLevelKeys.forEach(function (level) {
        var total = 0;
        var correct = 0;

        testQuestions.forEach(function (item, index) {
          if (item.level !== level) return;

          total += 1;

          if (testAnswers[index] === item.answer) {
            correct += 1;
          }
        });

        var percent = total ? Math.round((correct / total) * 100) : 0;
        var row = document.createElement("li");
        row.setAttribute("aria-label", level + ": " + correct + " de " + total + " acertos");

        var label = document.createElement("span");
        label.className = "test-breakdown-level";
        label.textContent = level;

        var track = document.createElement("span");
        track.className = "test-breakdown-track";

        var fill = document.createElement("span");
        fill.style.width = percent + "%";
        track.appendChild(fill);

        var count = document.createElement("span");
        count.className = "test-breakdown-count";
        count.textContent = correct + "/" + total;

        row.appendChild(label);
        row.appendChild(track);
        row.appendChild(count);
        resultBreakdown.appendChild(row);
      });

      resultReviewList.innerHTML = "";

      testQuestions.forEach(function (item, index) {
        var chosen = testAnswers[index];
        var isCorrect = chosen === item.answer;
        var itemEl = document.createElement("li");

        var question = document.createElement("p");
        question.className = "review-q";
        question.lang = "en";
        question.textContent = index + 1 + ". " + item.prompt;

        var answer = document.createElement("p");
        answer.className = isCorrect ? "review-ok" : "review-no";
        answer.textContent = isCorrect
          ? "Você acertou: " + item.options[item.answer] + "."
          : "Você marcou: " +
            (chosen !== undefined ? item.options[chosen] : "—") +
            ". Resposta correta: " +
            item.options[item.answer] +
            ".";

        var explanation = document.createElement("p");
        explanation.className = "review-explanation";
        explanation.textContent = item.explanation;

        itemEl.appendChild(question);
        itemEl.appendChild(answer);
        itemEl.appendChild(explanation);
        resultReviewList.appendChild(itemEl);
      });

      showTestScreen(testResult);
      testResult.focus({ preventScroll: true });
      scrollToTest();
    }

    testStart.addEventListener("click", startTest);
    quickStart.addEventListener("click", function () {
      if (!testIntro.hidden) startTest();
      else scrollToTest();
    });

    testOptions.addEventListener("change", function (event) {
      var input = event.target;

      if (!input || input.type !== "radio") return;

      testAnswers[testIndex] = Number(input.value);

      Array.prototype.forEach.call(testOptions.querySelectorAll(".test-option"), function (label) {
        var radio = label.querySelector("input");
        label.classList.toggle("is-selected", Boolean(radio && radio.checked));
      });

      testHint.hidden = true;
    });

    testForm.addEventListener("submit", function (event) {
      event.preventDefault();

      if (testAnswers[testIndex] === undefined) {
        testHint.hidden = false;
        focusTestOption();
        return;
      }

      if (testIndex < testQuestions.length - 1) {
        testIndex += 1;
        renderTestQuestion();
        focusTestOption();
      } else {
        finishTest();
      }
    });

    testBack.addEventListener("click", function () {
      if (testIndex === 0) return;

      testIndex -= 1;
      renderTestQuestion();
      focusTestOption();
    });

    testRetry.addEventListener("click", startTest);
  }

  /* ----------------------------------------------------------------------
     Compartilhar a aula (Web Share API com fallback de copiar link)
     ---------------------------------------------------------------------- */

  function copiarLink(url) {
    function fallback() {
      var area = document.createElement("textarea");
      var copiou = false;

      area.value = url;
      area.setAttribute("readonly", "");
      area.style.cssText = "position:fixed;top:0;left:0;opacity:0;pointer-events:none;";
      document.body.appendChild(area);
      area.select();

      try {
        copiou = document.execCommand("copy");
      } catch (error) {
        copiou = false;
      }

      area.remove();
      showToast(copiou ? "Link copiado!" : "Não consegui copiar. Copie o endereço do navegador.");
    }

    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(url).then(function () {
        showToast("Link copiado!");
      }, fallback);
      return;
    }

    fallback();
  }

  var shareLesson = document.getElementById("shareLesson");

  /* Imprimir a aula ou salvar em PDF usa os estilos de impressão do CSS. */
  var printLesson = document.getElementById("printLesson");

  if (printLesson) {
    printLesson.hidden = false;
    printLesson.addEventListener("click", function () {
      window.print();
    });
  }

  if (shareLesson) {
    shareLesson.addEventListener("click", function () {
      var url = window.location.href;
      var dados = {
        title: document.title,
        text: "Aula demonstrativa de Present Perfect — FluentMinds",
        url: url
      };

      if (navigator.share) {
        try {
          navigator.share(dados).catch(function (error) {
            if (!error || error.name !== "AbortError") {
              copiarLink(url);
            }
          });
        } catch (error) {
          copiarLink(url);
        }
      } else {
        copiarLink(url);
      }
    });
  }

  /* ----------------------------------------------------------------------
     Voltar ao topo
     ---------------------------------------------------------------------- */

  var backToTop = document.createElement("button");

  backToTop.type = "button";
  backToTop.className = "back-to-top";
  backToTop.setAttribute("aria-label", "Voltar ao topo");
  backToTop.setAttribute("aria-hidden", "true");
  backToTop.tabIndex = -1;
  backToTop.innerHTML =
    '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">' +
    '<path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round"/></svg>';
  document.body.appendChild(backToTop);

  var backToTopVisible = false;

  function updateBackToTop() {
    var mostrar = window.scrollY > 700;

    if (mostrar === backToTopVisible) return;
    backToTopVisible = mostrar;

    backToTop.classList.toggle("is-visible", mostrar);
    backToTop.setAttribute("aria-hidden", String(!mostrar));
    backToTop.tabIndex = mostrar ? 0 : -1;
  }

  window.addEventListener("scroll", updateBackToTop, { passive: true });
  updateBackToTop();

  backToTop.addEventListener("click", function () {
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion() ? "auto" : "smooth"
    });

    var marca = document.querySelector(".brand");

    if (marca) {
      marca.focus({ preventScroll: true });
    }
  });

  /* ----------------------------------------------------------------------
     Barra de progresso de leitura (página da aula)
     ---------------------------------------------------------------------- */

  var readingProgress = document.getElementById("readingProgress");

  if (readingProgress) {
    var progressoTicking = false;

    function updateReadingProgress() {
      var main = document.getElementById("conteudo");

      if (!main) return;

      var inicio = main.getBoundingClientRect().top + window.scrollY;
      var fim = inicio + main.offsetHeight - window.innerHeight;
      var percentual = fim > inicio ? ((window.scrollY - inicio) / (fim - inicio)) * 100 : 0;

      readingProgress.style.width = Math.max(0, Math.min(100, percentual)) + "%";
    }

    function requestReadingProgress() {
      if (progressoTicking) return;
      progressoTicking = true;

      window.requestAnimationFrame(function () {
        progressoTicking = false;
        updateReadingProgress();
      });
    }

    window.addEventListener("scroll", requestReadingProgress, { passive: true });
    window.addEventListener("resize", requestReadingProgress);
    updateReadingProgress();
  }
})();
