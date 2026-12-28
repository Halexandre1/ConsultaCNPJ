/* =====================================================================
   Consulta CNPJ · HAlexandre
   ---------------------------------------------------------------------
   • Aceita CNPJ numérico e alfanumérico (em vigor desde julho de 2026).
   • Fonte principal: BrasilAPI. Reserva automática: CNPJ.ws (pública).
   • Base local de CNAEs do Simples (Base_CNAE.csv) para anexo e alíquota.
   ===================================================================== */
(() => {
    'use strict';

    const APP_VERSION = '2.0.6';
    const HISTORY_KEY = 'cnpj-historico';
    const HISTORY_MAX = 12;
    const TIMEOUT_MS = 15000;

    const LINKS = {
        comprovante: 'https://solucoes.receita.fazenda.gov.br/Servicos/cnpjreva/cnpjreva_Solicitacao.asp',
        simples: 'https://consopt.www8.receita.fazenda.gov.br/consultaoptantes',
        cnd: 'https://servicos.receitafederal.gov.br/servico/certidoes/#/home/cnpj',
        fgts: 'https://consulta-crf.caixa.gov.br/consultacrf/pages/consultaEmpregador.jsf',
        cndt: 'https://cndt-certidao.tst.jus.br/inicio.faces',
        // Prefeitura de Goiânia: situação no Cadastro de Atividade Econômica (CAE / inscrição municipal)
        caeGoiania: 'https://www.goiania.go.gov.br/sistemas/sccae/asp/sccae00010r0.asp',
    };

    const SINTEGRA = {
        AC: 'http://sefaznet.ac.gov.br/sefazonline/servlet/hpfsincon',
        AL: 'https://cadastro.sefaz.al.gov.br/#/fic/',
        AP: 'https://www.sefaz.ap.gov.br/sate/seg/SEGf_AcessarFuncao.jsp?cdFuncao=CAD_011/',
        AM: 'http://www.sefaz.am.gov.br/sintegra/sintegra0.asp',
        BA: 'https://portal.sefaz.ba.gov.br/scripts/cadastro/cadastroBa/consultaBa.asp',
        CE: 'https://consultapublica.sefaz.ce.gov.br/sintegra/preparar-consultar',
        DF: 'https://ww1.receita.fazenda.df.gov.br/icms/sintegra-consulta',
        ES: 'https://internet.sefaz.es.gov.br/servicos/sintegra/',
        GO: 'https://appasp.sefaz.go.gov.br/Sintegra/Consulta',
        MA: 'https://sistemas1.sefaz.ma.gov.br/portalsefaz/jsp/pagina/pagina.jsf?codigo=39',
        MT: 'https://cfw.sefaz.mt.gov.br/sintegra/',
        MS: 'https://aac.servicos.ms.gov.br/AAC/faces/privado/pesquisaCce.xhtml',
        MG: 'https://consultapublica.fazenda.mg.gov.br/Sintegra/',
        PA: 'https://app.sefa.pa.gov.br/Sintegra/',
        PB: 'https://portaldocontribuinte.pb.gov.br/Sintegra',
        PR: 'http://www.sintegra.fazenda.pr.gov.br/sintegra/',
        PE: 'https://efisco.sefaz.pe.gov.br/sfi_trb_gcc/PRConsultarSintegra',
        PI: 'https://webas.sefaz.pi.gov.br/sintegra/',
        RJ: 'https://sincad.fazenda.rj.gov.br/sincad-web/index.jsf',
        RN: 'https://uvt.set.rn.gov.br/#/consultas/sintegra',
        RS: 'https://www.sefaz.rs.gov.br/SIN/SIN-CON.aspx',
        RO: 'https://sintegra.sefin.ro.gov.br/',
        RR: 'https://websys.sefaz.rr.gov.br/sintegra/',
        SC: 'https://tributario.sef.sc.gov.br/tax.NET/sat.siv.web/ConsultaPublicaDeCadastro.aspx',
        SP: 'https://www.cadesp.fazenda.sp.gov.br/Pages/Cadastro/Consultas/ConsultaPublica/ConsultaPublica.aspx',
        SE: 'https://security.sefaz.se.gov.br/SIC/sintegra/',
        TO: 'http://www.sintegra.sefaz.to.gov.br/',
    };

    const $ = (id) => document.getElementById(id);
    const sleep = (ms) => new Promise(r => setTimeout(r, ms));

    /** Escapa texto vindo das APIs antes de entrar no HTML. */
    const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    // Ícones usados dinamicamente (lidos por tools/build-icons.py):
    // #i-triangle-exclamation #i-circle-check #i-circle-info #i-id-card #i-scale-balanced #i-landmark
    // #i-file-shield #i-shield-halved #i-briefcase #i-arrow-up-right-from-square #i-location-dot
    // #i-copy #i-print #i-link #i-users
    // Empresa com endereço em Goiânia/GO (aceita "GOIANIA" ou "Goiânia", conforme a fonte dos dados)
    const ehGoiania = (end) => String(end?.uf || '').toUpperCase() === 'GO' &&
        String(end?.municipio || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase() === 'GOIANIA';
    const icon = (name) => `<svg class="ic"><use href="#i-${name}"/></svg>`;

    // ------------------------------------------------------------------
    // CNPJ: limpeza, máscara e dígito verificador (numérico e alfanumérico)
    // ------------------------------------------------------------------
    const Cnpj = {
        clean: (v) => String(v || '').toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 14),
        format(v) {
            const c = this.clean(v);
            let out = c.slice(0, 2);
            if (c.length > 2) out += '.' + c.slice(2, 5);
            if (c.length > 5) out += '.' + c.slice(5, 8);
            if (c.length > 8) out += '/' + c.slice(8, 12);
            if (c.length > 12) out += '-' + c.slice(12, 14);
            return out;
        },
        /** Módulo 11 com o valor ASCII − 48 (regra oficial da Receita para o formato alfanumérico). */
        digit(base) {
            const weights = base.length === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
            let sum = 0;
            for (let i = 0; i < base.length; i++) sum += (base.charCodeAt(i) - 48) * weights[i];
            const r = sum % 11;
            return r < 2 ? 0 : 11 - r;
        },
        /** Retorna '' se válido, ou a mensagem do problema. */
        problem(v) {
            const c = this.clean(v);
            if (c.length < 14) return `Faltam ${14 - c.length} caractere(s).`;
            if (!/^[0-9A-Z]{12}[0-9]{2}$/.test(c)) return 'Os dois últimos caracteres (dígitos verificadores) devem ser números.';
            if (/^(.)\1{13}$/.test(c)) return 'CNPJ inválido.';
            const d1 = this.digit(c.slice(0, 12));
            const d2 = this.digit(c.slice(0, 12) + d1);
            if (Number(c[12]) !== d1 || Number(c[13]) !== d2) return 'Dígito verificador não confere. Confira se o número foi digitado corretamente.';
            return '';
        },
        isAlpha: (c) => /[A-Z]/.test(c),
        /** Encontra todos os CNPJs (com ou sem máscara) dentro de um texto qualquer. */
        extractAll(text) {
            const found = String(text || '').toUpperCase().match(/[0-9A-Z]{2}\.?[0-9A-Z]{3}\.?[0-9A-Z]{3}\/?[0-9A-Z]{4}-?[0-9]{2}/g) || [];
            return [...new Set(found.map(f => this.clean(f)))];
        },
    };

    // ------------------------------------------------------------------
    // Formatação
    // ------------------------------------------------------------------
    const Fmt = {
        date(s) {
            if (!s) return '';
            const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
            return m ? `${m[3]}/${m[2]}/${m[1]}` : String(s);
        },
        age(s) {
            const m = String(s || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
            if (!m) return '';
            const start = new Date(+m[1], +m[2] - 1, +m[3]);
            const now = new Date();
            let years = now.getFullYear() - start.getFullYear();
            let months = now.getMonth() - start.getMonth();
            if (now.getDate() < start.getDate()) months--;
            if (months < 0) { years--; months += 12; }
            if (years > 0) return `há ${years} ano${years > 1 ? 's' : ''}`;
            if (months > 0) return `há ${months} ${months > 1 ? 'meses' : 'mês'}`;
            return 'há menos de 1 mês';
        },
        money(v) {
            const n = Number(v);
            if (!isFinite(n)) return '';
            return n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
        },
        cep(v) { const d = String(v || '').replace(/\D/g, ''); return d.length === 8 ? `${d.slice(0, 5)}-${d.slice(5)}` : (v || ''); },
        phone(v) {
            const d = String(v || '').replace(/\D/g, '');
            if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
            if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
            return v || '';
        },
        cnae(v) {
            const d = String(v || '').replace(/\D/g, '').padStart(7, '0');
            return d.length === 7 ? `${d.slice(0, 4)}-${d[4]}/${d.slice(5)}` : String(v || '');
        },
        pct(v) { return String(v).replace('.', ',') + '%'; },
        title(s) {
            // "SAO PAULO" → "São Paulo" seria adivinhar acentos; apenas ajusta a caixa.
            return String(s || '').toLowerCase().replace(/(^|[\s\-/(])([a-zà-ú])/g, (m, a, b) => a + b.toUpperCase())
                .replace(/\b(De|Da|Do|Das|Dos|E)\b/g, w => w.toLowerCase());
        },
    };

    // ------------------------------------------------------------------
    // Base local de CNAEs do Simples Nacional
    // ------------------------------------------------------------------
    const CnaeDB = {
        map: new Map(),
        ready: false,
        async load() {
            try {
                const res = await fetch('Base_CNAE.csv', { cache: 'no-cache' });
                if (!res.ok) throw new Error(res.status);
                const text = new TextDecoder('iso-8859-1').decode(await res.arrayBuffer());
                const rows = parseCsv(text, ';');
                const head = rows.shift().map(h => h.trim());
                const idx = (name) => head.findIndex(h => h.toLowerCase().startsWith(name));
                const iCode = idx('cnae'), iDesc = idx('descri'), iAnexo = idx('anexo'), iFr = idx('fator'), iAliq = idx('al');
                for (const r of rows) {
                    const code = (r[iCode] || '').replace(/\D/g, '');
                    if (!code) continue;
                    if (!this.map.has(code)) this.map.set(code, []);
                    this.map.get(code).push({
                        desc: (r[iDesc] || '').trim(),
                        anexo: (r[iAnexo] || '').trim(),
                        fatorR: /^s/i.test(r[iFr] || ''),
                        aliq: (r[iAliq] || '').trim(),
                    });
                }
                this.ready = true;
            } catch (e) {
                console.warn('Base de CNAEs indisponível:', e);
            }
        },
        /** Resumo para exibir: { tags:[{text,cls}], short } ou null quando o CNAE não está na base. */
        describe(code) {
            const list = this.map.get(String(code || '').replace(/\D/g, '').padStart(7, '0'));
            if (!list || !list.length) return null;
            if (list.some(e => e.fatorR)) {
                const iii = list.find(e => e.anexo === 'III');
                const v = list.find(e => e.anexo === 'V');
                const tags = [{ cls: 'fr', html: `Fator R` }];
                if (iii) tags.push({ html: `Anexo <b>III</b> · ${Fmt.pct(iii.aliq)} se folha ≥ 28% da receita` });
                if (v) tags.push({ html: `Anexo <b>V</b> · ${Fmt.pct(v.aliq)} se menor` });
                if (!iii && !v) list.forEach(e => tags.push({ html: `Anexo <b>${esc(e.anexo)}</b> · ${Fmt.pct(e.aliq)}` }));
                return { tags, short: 'III ou V (Fator R)' };
            }
            const uniq = [...new Map(list.map(e => [e.anexo + e.aliq, e])).values()];
            return {
                tags: uniq.map(e => ({ html: `Anexo <b>${esc(e.anexo)}</b> · alíquota inicial ${Fmt.pct(e.aliq)}` })),
                short: uniq.map(e => e.anexo).join(' / '),
            };
        },
    };

    function parseCsv(text, sep) {
        const rows = [];
        let row = [], field = '', quoted = false;
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (quoted) {
                if (ch === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
                else field += ch;
            } else if (ch === '"') quoted = true;
            else if (ch === sep) { row.push(field); field = ''; }
            else if (ch === '\n' || ch === '\r') {
                if (ch === '\r' && text[i + 1] === '\n') i++;
                row.push(field); field = '';
                if (row.some(f => f !== '')) rows.push(row);
                row = [];
            } else field += ch;
        }
        if (field || row.length) { row.push(field); rows.push(row); }
        return rows;
    }

    // ------------------------------------------------------------------
    // APIs: BrasilAPI (principal) e CNPJ.ws (reserva)
    // ------------------------------------------------------------------
    class ApiError extends Error {
        constructor(message, kind) { super(message); this.kind = kind; } // kind: notfound | limit | network | other
    }

    async function getJson(url) {
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
        let res;
        try {
            res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } });
        } catch (e) {
            throw new ApiError(e.name === 'AbortError' ? 'A consulta demorou demais.' : 'Sem conexão com o serviço.', 'network');
        } finally {
            clearTimeout(timer);
        }
        if (res.status === 404) throw new ApiError('CNPJ não encontrado.', 'notfound');
        if (res.status === 429) throw new ApiError('Limite de consultas atingido.', 'limit');
        if (!res.ok) throw new ApiError(`O serviço respondeu com erro ${res.status}.`, 'other');
        return res.json();
    }

    const Providers = {
        brasilapi: {
            label: 'BrasilAPI',
            url: 'https://brasilapi.com.br',
            async fetch(c) { return normalizeBrasilApi(await getJson(`https://brasilapi.com.br/api/cnpj/v1/${c}`)); },
        },
        cnpjws: {
            label: 'CNPJ.ws',
            url: 'https://www.cnpj.ws',
            async fetch(c) { return normalizeCnpjWs(await getJson(`https://publica.cnpj.ws/cnpj/${c}`)); },
        },
    };

    const cache = new Map();

    /** Consulta com reserva automática. CNPJs com letras vão direto à CNPJ.ws, que já aceita o formato. */
    async function lookup(cnpj) {
        if (cache.has(cnpj)) return cache.get(cnpj);
        const order = Cnpj.isAlpha(cnpj) ? ['cnpjws', 'brasilapi'] : ['brasilapi', 'cnpjws'];
        const errors = [];
        for (const key of order) {
            try {
                const data = await Providers[key].fetch(cnpj);
                data.source = key;
                data.fetchedAt = new Date();
                cache.set(cnpj, data);
                return data;
            } catch (err) {
                errors.push(err);
            }
        }
        if (errors.every(e => e.kind === 'notfound' || e.kind === 'other') && errors.some(e => e.kind === 'notfound')) {
            throw new ApiError('Este CNPJ não foi encontrado nas bases públicas. Se a empresa foi aberta há poucos dias, os dados podem ainda não ter sido publicados.', 'notfound');
        }
        if (errors.some(e => e.kind === 'limit')) {
            throw new ApiError('As APIs públicas atingiram o limite de consultas. Aguarde um minuto e tente de novo.', 'limit');
        }
        throw new ApiError('Não foi possível consultar agora. Verifique sua internet e tente novamente em instantes.', 'network');
    }

    function normalizeBrasilApi(d) {
        const tipo = d.descricao_tipo_de_logradouro || '';
        const logr = d.logradouro || '';
        const secundarios = (d.cnaes_secundarios || []).filter(c => c && Number(c.codigo));
        return {
            cnpj: Cnpj.clean(d.cnpj),
            razao: d.razao_social || '',
            fantasia: d.nome_fantasia || '',
            matrizFilial: d.descricao_identificador_matriz_filial || (d.identificador_matriz_filial === 1 ? 'MATRIZ' : d.identificador_matriz_filial === 2 ? 'FILIAL' : ''),
            situacao: d.descricao_situacao_cadastral || '',
            dataSituacao: d.data_situacao_cadastral || '',
            motivoSituacao: d.descricao_motivo_situacao_cadastral && !/sem motivo/i.test(d.descricao_motivo_situacao_cadastral) ? d.descricao_motivo_situacao_cadastral : '',
            abertura: d.data_inicio_atividade || '',
            natureza: d.natureza_juridica || '',
            porte: d.porte || d.descricao_porte || '',
            capital: d.capital_social,
            cnaePrincipal: { codigo: String(d.cnae_fiscal || ''), descricao: d.cnae_fiscal_descricao || '' },
            cnaesSecundarios: secundarios.map(c => ({ codigo: String(c.codigo), descricao: c.descricao })),
            endereco: {
                logradouro: tipo && !logr.toUpperCase().startsWith(tipo.toUpperCase()) ? `${tipo} ${logr}` : logr,
                numero: d.numero || '', complemento: d.complemento || '', bairro: d.bairro || '',
                municipio: d.municipio || '', uf: d.uf || '', cep: d.cep || '',
            },
            telefones: [d.ddd_telefone_1, d.ddd_telefone_2].filter(t => t && String(t).replace(/\D/g, '').length >= 10),
            email: (d.email || '').toLowerCase(),
            socios: (d.qsa || []).map(s => ({ nome: s.nome_socio, qualificacao: s.qualificacao_socio, entrada: s.data_entrada_sociedade, faixa: s.faixa_etaria })),
            simples: { optante: d.opcao_pelo_simples, opcao: d.data_opcao_pelo_simples, exclusao: d.data_exclusao_do_simples },
            mei: { optante: d.opcao_pelo_mei, opcao: d.data_opcao_pelo_mei, exclusao: d.data_exclusao_do_mei },
            inscricoesEstaduais: [],
        };
    }

    function normalizeCnpjWs(r) {
        const e = r.estabelecimento || {};
        const sim = r.simples;
        const yes = (v) => /^sim$/i.test(v || '');
        const activity = (a) => ({ codigo: String(a?.id || a?.subclasse || '').replace(/\D/g, ''), descricao: a?.descricao || '' });
        return {
            cnpj: Cnpj.clean(e.cnpj),
            razao: r.razao_social || '',
            fantasia: e.nome_fantasia || '',
            matrizFilial: (e.tipo || '').toUpperCase(),
            situacao: (e.situacao_cadastral || '').toUpperCase(),
            dataSituacao: e.data_situacao_cadastral || '',
            motivoSituacao: e.motivo_situacao_cadastral?.descricao && !/sem motivo/i.test(e.motivo_situacao_cadastral.descricao) ? e.motivo_situacao_cadastral.descricao : '',
            abertura: e.data_inicio_atividade || '',
            natureza: r.natureza_juridica ? `${r.natureza_juridica.id ? r.natureza_juridica.id.replace(/(\d{3})(\d)/, '$1-$2') + ' - ' : ''}${r.natureza_juridica.descricao}` : '',
            porte: r.porte?.descricao || '',
            capital: r.capital_social != null ? Number(r.capital_social) : null,
            cnaePrincipal: activity(e.atividade_principal),
            cnaesSecundarios: (e.atividades_secundarias || []).map(activity),
            endereco: {
                logradouro: [e.tipo_logradouro, e.logradouro].filter(Boolean).join(' '),
                numero: e.numero || '', complemento: e.complemento || '', bairro: e.bairro || '',
                municipio: e.cidade?.nome || '', uf: e.estado?.sigla || '', cep: e.cep || '',
            },
            telefones: [[e.ddd1, e.telefone1], [e.ddd2, e.telefone2]].filter(([a, b]) => a && b).map(([a, b]) => `${a}${b}`),
            email: (e.email || '').toLowerCase(),
            socios: (r.socios || []).map(s => ({ nome: s.nome, qualificacao: s.qualificacao_socio?.descricao, entrada: s.data_entrada, faixa: s.faixa_etaria })),
            simples: { optante: sim ? yes(sim.simples) : false, opcao: sim?.data_opcao_simples, exclusao: sim?.data_exclusao_simples },
            mei: { optante: sim ? yes(sim.mei) : false, opcao: sim?.data_opcao_mei, exclusao: sim?.data_exclusao_mei },
            inscricoesEstaduais: (e.inscricoes_estaduais || []).map(i => ({ ie: i.inscricao_estadual, ativo: i.ativo, uf: i.estado?.sigla })),
        };
    }

    function situationClass(s) {
        const v = String(s || '').toUpperCase();
        if (v === 'ATIVA') return 'ok';
        if (v === 'SUSPENSA' || v === 'INAPTA') return 'warn';
        if (v === 'BAIXADA' || v === 'NULA') return 'bad';
        return '';
    }

    function addressLine(e) {
        return [
            [e.logradouro, e.numero].filter(Boolean).join(', '),
            e.complemento, e.bairro,
            [e.municipio, e.uf].filter(Boolean).join(' - '),
            e.cep ? 'CEP ' + Fmt.cep(e.cep) : '',
        ].filter(Boolean).join(' · ');
    }

    // ------------------------------------------------------------------
    // Avisos e área de transferência
    // ------------------------------------------------------------------
    function toast(text, type = 'ok') {
        const el = document.createElement('div');
        el.className = 'toast' + (type === 'warn' ? ' warn' : '');
        el.innerHTML = `${icon(type === 'warn' ? 'triangle-exclamation' : 'circle-check')}<span></span>`;
        el.querySelector('span').textContent = text;
        $('toasts').appendChild(el);
        setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 260); }, 2800);
    }

    async function copyText(text, label = 'Copiado') {
        try {
            await navigator.clipboard.writeText(text);
        } catch (e) {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            try { document.execCommand('copy'); } catch (err) { toast('Não foi possível copiar', 'warn'); ta.remove(); return false; }
            ta.remove();
        }
        toast(label);
        return true;
    }

    const copyBtn = (value, label, inner = icon('copy')) => `<button type="button" class="copy-btn" data-copy="${esc(value)}" data-label="${esc(label)}" title="Copiar ${esc(label.toLowerCase())}" aria-label="Copiar ${esc(label.toLowerCase())}">${inner}</button>`;

    // ------------------------------------------------------------------
    // Histórico (compatível com o formato antigo do app)
    // ------------------------------------------------------------------
    const History = {
        get() {
            try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]').filter(i => i && i.cnpj); } catch (e) { return []; }
        },
        save(list) { try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, HISTORY_MAX))); } catch (e) { /* ignora */ } },
        add(d) {
            const list = this.get().filter(i => Cnpj.clean(i.cnpj) !== d.cnpj);
            list.unshift({ cnpj: d.cnpj, razaoSocial: d.razao, situacao: d.situacao, data: new Date().toISOString() });
            this.save(list);
            renderRecent();
        },
        clear() { this.save([]); renderRecent(); },
    };

    function renderRecent() {
        const list = History.get();
        $('recentWrap').hidden = !list.length;
        $('recentList').innerHTML = list.slice(0, 8).map(i => `
            <button type="button" class="chip" data-cnpj="${esc(Cnpj.clean(i.cnpj))}" title="${esc(Cnpj.format(i.cnpj))}">
                <i class="dot ${situationClass(i.situacao)}"></i><span>${esc(i.razaoSocial || Cnpj.format(i.cnpj))}</span>
            </button>`).join('');
    }

    // ------------------------------------------------------------------
    // Consulta individual
    // ------------------------------------------------------------------
    let current = null;
    let searchToken = 0;

    function updateHint() {
        const input = $('cnpjInput');
        const c = Cnpj.clean(input.value);
        const field = $('searchField');
        const hint = $('cnpjHint');
        $('clearInput').hidden = !c;
        field.classList.remove('valid', 'invalid');
        hint.className = 'search-hint';
        if (c.length < 14) {
            hint.textContent = c ? `Digite os 14 caracteres do CNPJ (${c.length}/14).` : 'Aceita CNPJ numérico e o novo formato com letras. Você também pode colar com pontos e barras.';
            return;
        }
        const p = Cnpj.problem(c);
        if (p) { field.classList.add('invalid'); hint.classList.add('bad'); hint.textContent = p; }
        else { field.classList.add('valid'); hint.classList.add('ok'); hint.textContent = Cnpj.isAlpha(c) ? 'CNPJ alfanumérico válido. Pressione Enter para consultar.' : 'CNPJ válido. Pressione Enter para consultar.'; }
    }

    async function search(raw, { push = true } = {}) {
        const c = Cnpj.clean(raw);
        $('cnpjInput').value = Cnpj.format(c);
        updateHint();
        const problem = Cnpj.problem(c);
        if (problem) {
            showNotice('bad', 'CNPJ inválido', problem);
            $('cnpjInput').focus();
            return;
        }
        const token = ++searchToken;
        document.body.classList.add('has-result');
        $('searchBtn').disabled = true;
        $('result').innerHTML = `<div class="skeleton" aria-label="Consultando"><div class="sk" style="height:190px"></div><div class="sk" style="height:120px"></div><div class="sk" style="height:260px"></div></div>`;
        try {
            const data = await lookup(c);
            if (token !== searchToken) return;
            current = data;
            renderResult(data);
            History.add(data);
            if (push) {
                const url = new URL(location.href);
                url.searchParams.set('cnpj', c);
                history.replaceState(null, '', url);
            }
            document.title = `${data.razao || Cnpj.format(c)} · Consulta CNPJ`;
        } catch (err) {
            if (token !== searchToken) return;
            showNotice(err.kind === 'notfound' ? 'warn' : 'bad', err.kind === 'notfound' ? 'Não encontrado' : 'Não foi possível consultar', err.message);
        } finally {
            if (token === searchToken) $('searchBtn').disabled = false;
        }
    }

    function showNotice(type, title, text) {
        Sticky.clear();
        document.body.classList.add('has-result');
        $('result').innerHTML = `<div class="notice ${type}">${icon(type === 'warn' ? 'circle-info' : 'triangle-exclamation')}<div><h3>${esc(title)}</h3><p>${esc(text)}</p></div></div>`;
    }

    function renderResult(d) {
        const sit = situationClass(d.situacao);
        const yesNo = (v) => v === true ? 'SIM' : v === false ? 'NÃO' : '—';
        const end = d.endereco;
        const addr = addressLine(end);
        const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([end.logradouro, end.numero, end.bairro, end.municipio, end.uf, Fmt.cep(end.cep)].filter(Boolean).join(', '))}`;

        const badges = [
            d.situacao && `<span class="badge ${sit}"><i class="dot ${sit}"></i>${esc(d.situacao)}</span>`,
            d.matrizFilial && `<span class="badge">${esc(d.matrizFilial)}</span>`,
            `<span class="badge ${d.simples.optante ? 'ok' : ''}">Simples: ${yesNo(d.simples.optante)}</span>`,
            `<span class="badge ${d.mei.optante ? 'info' : ''}">MEI: ${yesNo(d.mei.optante)}</span>`,
            d.porte && `<span class="badge">${esc(Fmt.title(d.porte))}</span>`,
        ].filter(Boolean).join('');

        const facts = [
            ['Abertura', Fmt.date(d.abertura), Fmt.age(d.abertura)],
            ['Situação desde', Fmt.date(d.dataSituacao), d.motivoSituacao ? Fmt.title(d.motivoSituacao) : ''],
            ['Natureza jurídica', d.natureza || '—', ''],
            ['Capital social', d.capital != null && d.capital !== '' ? Fmt.money(d.capital) : 'Não informado', ''],
        ].map(([dt, dd, sm]) => `<div class="fact"><dt>${dt}</dt><dd>${esc(dd || '—')}${sm ? `<small>${esc(sm)}</small>` : ''}</dd></div>`).join('');

        const contacts = [
            addr && `<div class="row"><dt>Endereço</dt><dd>${esc(addr)}</dd><span class="row-actions">${copyBtn(addr, 'Endereço')}<a class="copy-btn" href="${mapsUrl}" target="_blank" rel="noopener" title="Abrir no Google Maps" aria-label="Abrir no Google Maps">${icon('location-dot')}</a></span></div>`,
            ...d.telefones.map((t, i) => `<div class="row"><dt>Telefone${d.telefones.length > 1 ? ' ' + (i + 1) : ''}</dt><dd><a href="tel:+55${String(t).replace(/\D/g, '')}">${esc(Fmt.phone(t))}</a></dd><span class="row-actions">${copyBtn(Fmt.phone(t), 'Telefone')}</span></div>`),
            d.email && `<div class="row"><dt>E-mail</dt><dd><a href="mailto:${esc(d.email)}">${esc(d.email)}</a></dd><span class="row-actions">${copyBtn(d.email, 'E-mail')}</span></div>`,
            ...d.inscricoesEstaduais.map(i => `<div class="row"><dt>Inscrição estadual${i.uf ? ' (' + esc(i.uf) + ')' : ''}</dt><dd>${esc(i.ie)} <span class="badge ${i.ativo ? 'ok' : 'bad'}">${i.ativo ? 'Ativa' : 'Inativa'}</span></dd><span class="row-actions">${copyBtn(i.ie, 'Inscrição estadual')}</span></div>`),
        ].filter(Boolean).join('') || '<p class="muted">Sem dados de contato informados.</p>';

        const cnaeItem = (c) => {
            const info = CnaeDB.describe(c.codigo);
            const tags = info ? info.tags.map(t => `<span class="tag ${t.cls || ''}">${t.html}</span>`).join('')
                : (CnaeDB.ready ? '<span class="tag">Sem referência na tabela do Simples</span>' : '');
            return `<div class="cnae" data-search="${esc((Fmt.cnae(c.codigo) + ' ' + c.codigo + ' ' + c.descricao).toLowerCase())}">
                <div class="cnae-head"><span class="cnae-code mono">${esc(Fmt.cnae(c.codigo))}</span><span class="cnae-desc">${esc(c.descricao)}</span></div>
                ${tags ? `<div class="cnae-tags">${tags}</div>` : ''}
            </div>`;
        };
        const sec = d.cnaesSecundarios;

        const individual = d.mei.optante || /empres[aá]rio individual|213-?5/i.test(d.natureza || '');
        const owner = String(d.razao || '').replace(/[\s.\-]*\d{11}$/, '').replace(/[\s.\-]*\*+\d*\*+$/, '').trim();
        const noPartners = individual
            ? `<div class="owner"><span class="avatar">${esc(initials(owner))}</span><div><b>${esc(owner || 'Titular')}</b><p>Titular da empresa individual${d.mei.optante ? ' (MEI)' : ''}. A Receita Federal não publica quadro de sócios para empresário individual e MEI: o responsável é o próprio empresário.</p></div></div>`
            : `<p class="muted">Quadro societário não informado pela fonte (${esc(Providers[d.source].label)}).</p>`;
        const people = d.socios.length ? `<div class="people">${d.socios.map(s => `
            <div class="person"><span class="avatar">${esc(initials(s.nome))}</span>
                <div class="p-info"><b>${esc(s.nome)}</b><span>${esc(s.qualificacao || 'Sócio')}</span>${s.entrada ? `<span>Desde ${esc(Fmt.date(s.entrada))}</span>` : ''}</div>
            </div>`).join('')}</div>` : noPartners;

        const regimeBox = (title, r) => `
            <div class="regime-box">
                <h4>${title} <span class="badge ${r.optante ? 'ok' : ''}">${yesNo(r.optante)}</span></h4>
                ${r.opcao ? `<p>Opção em ${esc(Fmt.date(r.opcao))}</p>` : ''}
                ${r.exclusao ? `<p>Exclusão em ${esc(Fmt.date(r.exclusao))}</p>` : ''}
                ${!r.opcao && !r.exclusao ? '<p class="muted">Sem datas registradas.</p>' : ''}
            </div>`;

        const link = (url, ic, title, sub) => `<a class="link-card" href="${url}" target="_blank" rel="noopener" data-prefill="${esc(d.cnpj)}">
            <span class="ic-box">${icon(ic)}</span><span class="lc-text"><b>${title}</b><small>${sub}</small></span><span class="ext">${icon('arrow-up-right-from-square')}</span></a>`;
        const links = [
            link(`${LINKS.comprovante}?cnpj=${encodeURIComponent(d.cnpj)}`, 'id-card', 'Comprovante de CNPJ', 'Cartão CNPJ oficial (Receita)'),
            link(LINKS.simples, 'scale-balanced', 'Consulta Optantes', 'Simples Nacional e Simei'),
            SINTEGRA[end.uf] && link(SINTEGRA[end.uf], 'landmark', `Inscrição estadual (${esc(end.uf)})`, 'Sintegra / Sefaz'),
            ehGoiania(end) && link(LINKS.caeGoiania, 'building', 'Inscrição municipal (Goiânia)', 'CAE · Prefeitura'),
            link(LINKS.cnd, 'file-shield', 'Certidão federal', 'Receita Federal e PGFN'),
            link(LINKS.fgts, 'shield-halved', 'Regularidade do FGTS', 'CRF · Caixa'),
            link(LINKS.cndt, 'briefcase', 'Certidão trabalhista', 'CNDT · TST'),
        ].filter(Boolean).join('');

        const src = Providers[d.source];
        const when = d.fetchedAt.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

        $('result').innerHTML = `
            <div class="print-only print-head">
                <span style="display:flex;gap:10px;align-items:center"><span class="brand-logo"><img src="assets/img/logo-marca.png" alt="" width="36" height="36"></span><b>Resumo do CNPJ · HAlexandre</b></span>
                <span>Gerado em ${esc(when)}</span>
            </div>

            <article class="card">
                <div class="company">
                    <div>
                        <h2 class="company-name">${esc(d.razao || 'Razão social não informada')}</h2>
                        ${d.fantasia ? `<p class="company-fantasy">${esc(d.fantasia)}</p>` : ''}
                        <div class="company-id"><span class="mono cnpj-big">${esc(Cnpj.format(d.cnpj))}</span>${copyBtn(d.cnpj, 'CNPJ sem pontuação')}${copyBtn(Cnpj.format(d.cnpj), 'CNPJ com pontuação', '<small class="copy-raw">com pontos</small>')}</div>
                        <div class="badges">${badges}</div>
                    </div>
                    <div class="company-actions">
                        <button type="button" class="btn btn-primary btn-sm" data-action="copy-all">${icon('copy')} Copiar todos os dados</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-action="print">${icon('print')} Imprimir ou salvar PDF</button>
                        <button type="button" class="btn btn-secondary btn-sm" data-action="share">${icon('link')} Copiar link da consulta</button>
                    </div>
                </div>
                <dl class="facts">${facts}</dl>
            </article>

            <div class="grid-2">
                <section class="card">
                    <h3 class="card-title">${icon('location-dot')} Endereço e contato</h3>
                    <dl class="rows">${contacts}</dl>
                </section>
                <section class="card">
                    <h3 class="card-title">${icon('scale-balanced')} Simples Nacional e MEI</h3>
                    <div class="regime">${regimeBox('Simples Nacional', d.simples)}${regimeBox('SIMEI (MEI)', d.mei)}</div>
                    <p class="muted small" style="margin:12px 0 0">Anexo e alíquota inicial dos CNAEs vêm de uma tabela de referência (Contabilizei, atualizada em 14/08/2026). Confira sempre na legislação.</p>
                </section>
            </div>

            <section class="card">
                <h3 class="card-title">${icon('briefcase')} Atividades (CNAE) <span class="count">${1 + sec.length} no total</span></h3>
                <div class="cnae-label" style="margin-top:0">Principal</div>
                <div class="cnae-main">${cnaeItem(d.cnaePrincipal)}</div>
                ${sec.length ? `
                    <div class="cnae-label">Secundárias (${sec.length})</div>
                    ${sec.length > 6 ? `<input type="search" class="cnae-filter" id="cnaeFilter" placeholder="Filtrar por código ou descrição" aria-label="Filtrar atividades secundárias">` : ''}
                    <div class="cnae-list" id="cnaeList">${sec.map(cnaeItem).join('')}</div>` : ''}
            </section>

            <section class="card">
                <h3 class="card-title">${icon('users')} ${d.socios.length || !individual ? 'Quadro de sócios e administradores' : 'Titular'} <span class="count">${d.socios.length || ''}</span></h3>
                ${people}
            </section>

            <section class="card links-card">
                <h3 class="card-title">${icon('arrow-up-right-from-square')} Consultas e certidões oficiais</h3>
                <p class="prefill-hint">${icon('copy')} Ao abrir um destes sites, o CNPJ <b class="mono">${esc(d.cnpj)}</b> já vai copiado: clique no campo, cole com <kbd>Ctrl</kbd>+<kbd>V</kbd>, resolva o captcha e consulte.</p>
                <div class="links">${links}</div>
            </section>

            <p class="source">Fonte: <a href="${src.url}" target="_blank" rel="noopener">${src.label}</a>, com dados abertos da Receita Federal · consultado em ${esc(when)}. Os dados podem ter alguns dias de atraso.</p>
            <p class="print-only print-note">Resumo informativo gerado a partir de dados públicos. Não substitui o Comprovante de Inscrição e de Situação Cadastral emitido pela Receita Federal.</p>`;

        Sticky.set(d);

        const filter = $('cnaeFilter');
        if (filter) {
            filter.addEventListener('input', () => {
                const q = filter.value.trim().toLowerCase();
                $('cnaeList').querySelectorAll('.cnae').forEach(el => { el.hidden = q && !el.dataset.search.includes(q); });
            });
        }
    }

    // Barra fixa: mostra de quem é a consulta quando o cabeçalho do resultado sai da tela
    const Sticky = {
        io: null,
        set(d) {
            const sit = situationClass(d.situacao);
            $('stickyName').textContent = d.razao || Cnpj.format(d.cnpj);
            $('stickyName').title = d.razao || '';
            $('stickyCnpj').textContent = Cnpj.format(d.cnpj) + (d.fantasia ? ' · ' + d.fantasia : '');
            $('stickyDot').className = 'dot ' + sit;
            $('stickyBadges').innerHTML = [
                d.situacao && `<span class="badge ${sit}">${esc(d.situacao)}</span>`,
                `<span class="badge ${d.simples.optante ? 'ok' : ''}">Simples: ${d.simples.optante ? 'SIM' : 'NÃO'}</span>`,
                d.mei.optante && `<span class="badge info">MEI</span>`,
            ].filter(Boolean).join('');
            $('stickyCo').hidden = false;
            if (this.io) this.io.disconnect();
            const target = document.querySelector('.company');
            this.io = new IntersectionObserver(([e]) => {
                $('stickyCo').classList.toggle('show', !e.isIntersecting && e.boundingClientRect.top < 0);
            }, { rootMargin: `-${document.querySelector('.topbar').offsetHeight}px 0px 0px 0px` });
            if (target) this.io.observe(target);
        },
        clear() {
            if (this.io) this.io.disconnect();
            $('stickyCo').classList.remove('show');
            $('stickyCo').hidden = true;
        },
    };

    function initials(name) {
        const words = String(name || '').trim().split(/\s+/).filter(Boolean);
        const big = words.filter(w => w.length > 2);
        const p = big.length ? big : words;
        if (!p.length) return '?';
        return (p[0][0] + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
    }

    function summaryText(d) {
        const e = d.endereco;
        const lines = [
            `${d.razao}${d.fantasia ? ` (${d.fantasia})` : ''}`,
            `CNPJ: ${Cnpj.format(d.cnpj)}${d.matrizFilial ? ` · ${d.matrizFilial}` : ''}`,
            `Situação: ${d.situacao}${d.dataSituacao ? ` desde ${Fmt.date(d.dataSituacao)}` : ''}`,
            d.abertura && `Abertura: ${Fmt.date(d.abertura)}`,
            d.natureza && `Natureza jurídica: ${d.natureza}`,
            d.porte && `Porte: ${d.porte}`,
            d.capital != null && `Capital social: ${Fmt.money(d.capital)}`,
            `Simples Nacional: ${d.simples.optante ? 'SIM' : 'NÃO'} · MEI: ${d.mei.optante ? 'SIM' : 'NÃO'}`,
            `CNAE principal: ${Fmt.cnae(d.cnaePrincipal.codigo)} - ${d.cnaePrincipal.descricao}`,
            d.cnaesSecundarios.length && `CNAEs secundários:\n${d.cnaesSecundarios.map(c => `  ${Fmt.cnae(c.codigo)} - ${c.descricao}`).join('\n')}`,
            `Endereço: ${addressLine(e)}`,
            d.telefones.length && `Telefone: ${d.telefones.map(Fmt.phone).join(' / ')}`,
            d.email && `E-mail: ${d.email}`,
            d.inscricoesEstaduais.length && `Inscrição estadual: ${d.inscricoesEstaduais.map(i => `${i.ie} (${i.uf}${i.ativo ? '' : ', inativa'})`).join(', ')}`,
            d.socios.length && `Sócios:\n${d.socios.map(s => `  ${s.nome} - ${s.qualificacao || ''}`).join('\n')}`,
            `Fonte: ${Providers[d.source].label} (dados abertos da Receita Federal), consultado em ${d.fetchedAt.toLocaleString('pt-BR')}`,
        ];
        return lines.filter(Boolean).join('\n');
    }

    // ------------------------------------------------------------------
    // Consulta em lote
    // ------------------------------------------------------------------
    const Batch = {
        rows: [],
        running: false,
        stop: false,

        parse() { return Cnpj.extractAll($('batchText').value); },

        updateCount() {
            const list = this.parse();
            const invalid = list.filter(c => Cnpj.problem(c)).length;
            $('batchCount').textContent = list.length
                ? `${list.length} CNPJ${list.length > 1 ? 's' : ''} encontrado${list.length > 1 ? 's' : ''}${invalid ? ` · ${invalid} com dígito inválido` : ''}`
                : 'Nenhum CNPJ';
            $('batchRun').disabled = !list.length || this.running;
        },

        async run() {
            const list = this.parse();
            if (!list.length || this.running) return;
            this.running = true;
            this.stop = false;
            this.rows = [];
            $('batchRun').disabled = true;
            $('batchStop').hidden = false;
            $('batchProgress').hidden = false;
            $('batchTools').hidden = false;
            $('batchTableWrap').hidden = false;
            const tbody = $('batchTable').querySelector('tbody');
            tbody.innerHTML = '';

            for (let i = 0; i < list.length && !this.stop; i++) {
                const c = list[i];
                $('batchBar').style.width = `${(i / list.length) * 100}%`;
                $('batchProgressText').textContent = `Consultando ${i + 1} de ${list.length}…`;
                let row;
                const problem = Cnpj.problem(c);
                if (problem) {
                    row = { cnpj: c, erro: 'CNPJ inválido' };
                } else {
                    try {
                        const wasCached = cache.has(c);
                        let d;
                        try { d = await lookup(c); }
                        catch (err) {
                            if (err.kind !== 'limit') throw err;
                            $('batchProgressText').textContent = 'Limite das APIs atingido. Aguardando 20 segundos…';
                            await sleep(20000);
                            d = await lookup(c);
                        }
                        row = { cnpj: c, d };
                        if (!wasCached && i < list.length - 1) await sleep(350);
                    } catch (err) {
                        row = { cnpj: c, erro: err.kind === 'notfound' ? 'Não encontrado' : 'Falha na consulta' };
                    }
                }
                this.rows.push(row);
                tbody.insertAdjacentHTML('beforeend', this.rowHtml(row));
                this.summary();
            }
            $('batchBar').style.width = '100%';
            $('batchProgressText').textContent = this.stop ? `Interrompido · ${this.rows.length} de ${list.length}` : `Concluído · ${list.length} CNPJ${list.length > 1 ? 's' : ''}`;
            this.running = false;
            $('batchStop').hidden = true;
            this.updateCount();
        },

        fields(row) {
            const d = row.d;
            if (!d) return [Cnpj.format(row.cnpj), row.erro, '', '', '', '', '', ''];
            const info = CnaeDB.describe(d.cnaePrincipal.codigo);
            return [
                Cnpj.format(d.cnpj), d.razao, d.situacao,
                d.simples.optante ? 'SIM' : 'NÃO', d.mei.optante ? 'SIM' : 'NÃO',
                [d.endereco.municipio, d.endereco.uf].filter(Boolean).join('/'),
                `${Fmt.cnae(d.cnaePrincipal.codigo)} - ${d.cnaePrincipal.descricao}`,
                info ? info.short : '',
            ];
        },

        rowHtml(row) {
            const f = this.fields(row);
            if (!row.d) return `<tr class="err"><td class="mono">${esc(f[0])}</td><td colspan="7">${esc(f[1])}</td></tr>`;
            const sit = situationClass(f[2]);
            return `<tr data-cnpj="${esc(row.cnpj)}" title="Abrir detalhes">
                <td class="mono">${esc(f[0])}</td><td>${esc(f[1])}</td>
                <td><span class="badge ${sit}">${esc(f[2])}</span></td><td>${esc(f[3])}</td><td>${esc(f[4])}</td>
                <td>${esc(f[5])}</td><td>${esc(f[6])}</td><td>${esc(f[7])}</td></tr>`;
        },

        summary() {
            const ok = this.rows.filter(r => r.d);
            const ativas = ok.filter(r => r.d.situacao === 'ATIVA').length;
            const erros = this.rows.length - ok.length;
            $('batchSummary').textContent = `${ok.length} consultado${ok.length !== 1 ? 's' : ''} · ${ativas} ativa${ativas !== 1 ? 's' : ''}${erros ? ` · ${erros} com problema` : ''}`;
        },

        table(sep) {
            const head = ['CNPJ', 'Razão social', 'Situação', 'Simples', 'MEI', 'Município/UF', 'CNAE principal', 'Anexo (referência)'];
            const clean = (v) => String(v ?? '').replace(/[\t\r\n]+/g, ' ');
            const cell = sep === '\t' ? clean : (v) => `"${clean(v).replace(/"/g, '""')}"`;
            return [head, ...this.rows.map(r => this.fields(r))].map(r => r.map(cell).join(sep)).join('\r\n');
        },

        copy() { if (this.rows.length) copyText(this.table('\t'), 'Tabela copiada. Cole no Excel com Ctrl+V'); },

        csv() {
            if (!this.rows.length) return;
            const blob = new Blob(['﻿' + this.table(';')], { type: 'text/csv;charset=utf-8' });
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `consulta_cnpj_${new Date().toISOString().slice(0, 10)}.csv`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 5000);
            toast('CSV baixado');
        },
    };

    // ------------------------------------------------------------------
    // Navegação entre abas
    // ------------------------------------------------------------------
    function showTab(name) {
        const single = name === 'single';
        $('tabSingle').setAttribute('aria-selected', single);
        $('tabBatch').setAttribute('aria-selected', !single);
        $('viewSingle').hidden = !single;
        $('viewBatch').hidden = single;
        $('stickyCo').classList.toggle('off', !single);
        (single ? $('cnpjInput') : $('batchText')).focus();
    }

    // ------------------------------------------------------------------
    // Eventos
    // ------------------------------------------------------------------
    function bind() {
        const input = $('cnpjInput');
        input.addEventListener('input', () => {
            const pos = input.selectionStart;
            const before = input.value.length;
            input.value = Cnpj.format(input.value);
            const diff = input.value.length - before;
            try { input.setSelectionRange(pos + diff, pos + diff); } catch (e) { /* ignora */ }
            updateHint();
        });
        input.addEventListener('paste', (e) => {
            const text = (e.clipboardData || window.clipboardData).getData('text');
            const many = Cnpj.extractAll(text);
            if (many.length > 1) {
                e.preventDefault();
                $('batchText').value = many.map(c => Cnpj.format(c)).join('\n');
                showTab('batch');
                Batch.updateCount();
                toast(`${many.length} CNPJs colados na consulta em lote`);
            } else if (many.length === 1) {
                e.preventDefault();
                input.value = Cnpj.format(many[0]);
                updateHint();
                if (!Cnpj.problem(many[0])) search(many[0]);
            }
        });
        $('searchForm').addEventListener('submit', (e) => { e.preventDefault(); search(input.value); });
        $('clearInput').addEventListener('click', () => { input.value = ''; updateHint(); input.focus(); });

        $('recentList').addEventListener('click', (e) => {
            const chip = e.target.closest('[data-cnpj]');
            if (chip) search(chip.dataset.cnpj);
        });
        $('clearHistory').addEventListener('click', () => { History.clear(); toast('Histórico apagado'); });

        $('result').addEventListener('click', (e) => {
            // Links oficiais: copia o CNPJ (só números/letras) para colar no formulário do site
            const pre = e.target.closest('[data-prefill]');
            if (pre) {
                const value = pre.dataset.prefill;
                const done = () => toast(`CNPJ ${value} copiado. No site, cole com Ctrl+V`);
                if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(value).then(done, () => {});
                return; // o link abre normalmente em nova aba
            }
            const cp = e.target.closest('[data-copy]');
            if (cp) {
                copyText(cp.dataset.copy, `${cp.dataset.label} copiado`).then(ok => {
                    if (!ok) return;
                    cp.classList.add('done');
                    setTimeout(() => cp.classList.remove('done'), 1200);
                });
                return;
            }
            const act = e.target.closest('[data-action]')?.dataset.action;
            if (!act || !current) return;
            if (act === 'copy-all') copyText(summaryText(current), 'Dados copiados');
            if (act === 'print') window.print();
            if (act === 'share') {
                const url = new URL(location.href);
                url.search = '';
                url.searchParams.set('cnpj', current.cnpj);
                copyText(url.href, 'Link copiado. Quem abrir verá esta consulta');
            }
        });

        $('stickyCopy').addEventListener('click', () => { if (current) copyText(current.cnpj, `CNPJ ${current.cnpj} copiado (sem pontuação)`); });
        $('stickyNew').addEventListener('click', () => {
            window.scrollTo({ top: 0, behavior: 'smooth' });
            input.select();
            input.focus({ preventScroll: true });
        });

        $('tabSingle').addEventListener('click', () => showTab('single'));
        $('tabBatch').addEventListener('click', () => showTab('batch'));
        $('batchText').addEventListener('input', () => Batch.updateCount());
        $('batchRun').addEventListener('click', () => Batch.run());
        $('batchStop').addEventListener('click', () => { Batch.stop = true; });
        $('batchCopy').addEventListener('click', () => Batch.copy());
        $('batchCsv').addEventListener('click', () => Batch.csv());
        $('batchTable').addEventListener('click', (e) => {
            const tr = e.target.closest('tr[data-cnpj]');
            if (tr) { showTab('single'); search(tr.dataset.cnpj); window.scrollTo(0, 0); }
        });

        $('themeToggle').addEventListener('click', () => {
            const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
            document.documentElement.dataset.theme = next;
            try { localStorage.setItem('cnpj-theme', next); } catch (e) { /* ignora */ }
        });

        document.addEventListener('keydown', (e) => {
            const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
            if (e.key === '/' && !typing) { e.preventDefault(); showTab('single'); input.select(); }
        });

        $('appVersion').textContent = APP_VERSION;
        // O rodapé é fixo: reserva o espaço dele no fim da página para não cobrir conteúdo
        const setFooterH = () => document.body.style.setProperty('--footer-h', $('footer').offsetHeight + 'px');
        setFooterH();
        new ResizeObserver(setFooterH).observe($('footer'));
        $('year').textContent = new Date().getFullYear();
    }

    // ------------------------------------------------------------------
    // Início
    // ------------------------------------------------------------------
    bind();
    renderRecent();
    updateHint();
    const ready = CnaeDB.load();

    const fromUrl = new URLSearchParams(location.search).get('cnpj');
    if (fromUrl) ready.then(() => search(fromUrl, { push: false }));
    else $('cnpjInput').focus();

    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !new URLSearchParams(location.search).has('nosw')) {
        navigator.serviceWorker.register('sw.js').catch(() => {});
    }

    // Exposto para testes automatizados e depuração no console
    window.ConsultaCNPJ = { version: APP_VERSION, Cnpj, CnaeDB, lookup };
})();
