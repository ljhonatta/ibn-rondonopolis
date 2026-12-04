import { createContext, useContext, useEffect, useState } from 'react'
import { Check, Loader2, Minus, PartyPopper, Plus, Sparkles, X } from 'lucide-react'
import { useSite } from '../lib/site'
import { hasSupabase, insert } from '../lib/api'
import { waLink } from '../lib/utils'
import { hojeISO } from '../lib/dinheiro'

// Culto da Virada: faixa fixa no topo + pop-up que aparece sozinho na 1ª visita.
// Confirmação salva no sistema e segue para o WhatsApp da igreja.
const CHAVE = 'ibn-virada-2026'
const ViradaContext = createContext(null)
export const useVirada = () => useContext(ViradaContext)

const lerEstado = () => {
  try {
    return JSON.parse(localStorage.getItem(CHAVE)) || {}
  } catch {
    return {}
  }
}
const salvarEstado = (v) => {
  try {
    localStorage.setItem(CHAVE, JSON.stringify({ ...lerEstado(), ...v }))
  } catch {}
}

export function dataVirada(v) {
  const d = new Date(`${v.data}T12:00`)
  const dia = d.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' })
  const h = v.horario ? v.horario.replace(':00', 'h').replace(':', 'h') : ''
  return {
    longa: `${dia}${h ? `, a partir das ${h}` : ''}`,
    curta: `${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}${h ? ` · ${h}` : ''}`,
  }
}

export function ViradaProvider({ children }) {
  const { virada } = useSite()
  const ativa = virada?.ativo && hojeISO() <= virada.data
  const [aberto, setAberto] = useState(false)
  const [faixa, setFaixa] = useState(() => !lerEstado().faixaFechada)

  // Link de divulgação (ibnrondonopolis.com/virada): abre o pop-up na hora, sempre
  useEffect(() => {
    if (ativa && location.pathname.replace(/\/$/, '') === '/virada') setAberto(true)
  }, [ativa])

  // Pop-up sozinho: 1ª visita (ou 3 dias depois de fechar), nunca depois de confirmar
  useEffect(() => {
    if (!ativa || location.pathname.replace(/\/$/, '') === '/virada') return
    const e = lerEstado()
    if (e.confirmado || (e.fechadoEm && Date.now() - e.fechadoEm < 3 * 86400000)) return
    const t = setTimeout(() => setAberto(true), 2500)
    return () => clearTimeout(t)
  }, [ativa])

  const mostraFaixa = ativa && faixa
  useEffect(() => {
    document.documentElement.style.setProperty('--faixa', mostraFaixa ? '44px' : '0px')
  }, [mostraFaixa])

  const value = {
    ativa,
    virada,
    mostraFaixa,
    abrir: () => setAberto(true),
    fechar: () => (setAberto(false), salvarEstado({ fechadoEm: Date.now() })),
    fecharFaixa: () => (setFaixa(false), salvarEstado({ faixaFechada: true })),
  }
  return (
    <ViradaContext.Provider value={value}>
      {children}
      {ativa && aberto && <Popup />}
    </ViradaContext.Provider>
  )
}

// Faixa no topo do site (fica dentro do cabeçalho fixo)
export function FaixaVirada() {
  const v = useVirada()
  if (!v?.mostraFaixa) return null
  const d = dataVirada(v.virada)
  return (
    <div className="relative h-11 overflow-hidden bg-gradient-to-r from-brand-dark via-brand to-brand-dark text-white">
      <div className="container-site flex h-full items-center justify-center gap-2 pr-10 text-[13px] sm:gap-4 sm:text-sm">
        <Sparkles size={16} className="hidden shrink-0 sm:block" />
        <p className="min-w-0 truncate font-semibold">
          <span className="sm:hidden">{v.virada.titulo} · {d.curta}</span>
          <span className="hidden sm:inline">Você vai participar do {v.virada.titulo} com a gente? {d.longa}</span>
        </p>
        <button onClick={v.abrir} className="shrink-0 rounded-full bg-white px-3 py-1 font-display text-[11px] font-extrabold uppercase tracking-wider text-brand transition hover:bg-ink hover:text-white sm:px-4 sm:text-xs">
          <span className="sm:hidden">Confirmar</span><span className="hidden sm:inline">Confirmar presença</span>
        </button>
      </div>
      <button onClick={v.fecharFaixa} className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center text-white/70 hover:text-white" aria-label="Fechar aviso">
        <X size={16} />
      </button>
    </div>
  )
}

function Popup() {
  const { site } = useSite()
  const v = useVirada()
  const d = dataVirada(v.virada)
  const [f, setF] = useState({ nome: '', whatsapp: '', pessoas: 1, criancas: 0, perfil: 'Visitante', observacao: '', website: '' })
  const [estado, setEstado] = useState('form') // form | enviando | ok
  const [erro, setErro] = useState('')

  useEffect(() => {
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])

  // Depois de confirmar, a pessoa entra no grupo do Culto da Virada (sem grupo cadastrado, vai para o WhatsApp da igreja)
  const mensagem = `Olá! Sou ${f.nome.trim()} e confirmo minha presença no ${v.virada.titulo} (${d.longa})${f.pessoas > 1 ? ` com ${f.pessoas} pessoas` : ''}. 🙌`
  const destino = v.virada.grupo || waLink(site.whatsapp, mensagem)
  const adultos = f.pessoas - f.criancas

  async function enviar(e) {
    e.preventDefault()
    if (f.website) return
    setErro('')
    setEstado('enviando')
    try {
      if (hasSupabase) {
        await insert('virada_confirmacoes', {
          nome: f.nome.trim(), whatsapp: f.whatsapp.trim(), pessoas: f.pessoas, criancas: f.criancas, perfil: f.perfil, observacao: f.observacao.trim() || null,
        })
      }
      salvarEstado({ confirmado: true })
      setEstado('ok')
      // Segue para o WhatsApp da igreja para confirmar (o botão fica como reserva)
      setTimeout(() => { window.location.href = destino }, 1800)
    } catch {
      setEstado('form')
      setErro('Não conseguimos salvar agora. Tente de novo ou confirme direto pelo WhatsApp.')
    }
  }

  return (
    <div className="fixed inset-0 z-[90] flex items-end justify-center bg-ink/70 backdrop-blur-sm sm:items-center sm:p-6" onClick={v.fechar}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative max-h-[94svh] w-full max-w-md animate-[fadeUp_.4s_ease-out_both] overflow-y-auto overscroll-contain rounded-t-[2rem] bg-white sm:rounded-[2rem]"
        role="dialog"
        aria-modal="true"
        aria-label={`Confirmar presença no ${v.virada.titulo}`}
      >
        {/* Arte oficial do culto */}
        <div className="relative bg-[#f4efe9]">
          <img src="/img/virada.jpg" alt={`${v.virada.titulo}: ${d.longa}`} className="h-64 w-full object-cover object-[center_52%] sm:h-72" />
          <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-white to-transparent" />
          <button onClick={v.fechar} className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-ink/60 text-white backdrop-blur hover:bg-ink" aria-label="Fechar">
            <X size={20} />
          </button>
        </div>
        <div className="px-6 pt-2 text-center">
          <h2 className="font-display text-xl font-black uppercase leading-tight">Você vai com a gente?</h2>
          <p className="mt-1 flex items-center justify-center gap-1.5 text-sm font-semibold text-[#a8741e]"><PartyPopper size={15} /> {d.longa}</p>
          <p className="mt-2 text-sm leading-relaxed text-ink/65">{v.virada.texto}</p>
        </div>

        {estado === 'ok' ? (
          <div className="px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 text-center">
            <span className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-emerald-500 text-white"><Check size={30} /></span>
            <p className="mt-4 text-lg font-semibold">Presença registrada! Que alegria ter você com a gente.</p>
            <p className="mt-1 text-sm text-ink/60">{v.virada.grupo ? 'Agora entre no grupo do Culto da Virada para receber as novidades.' : 'Agora é só confirmar no WhatsApp da igreja.'}</p>
            <a href={destino} className="btn mt-6 w-full bg-[#25D366] text-white">{v.virada.grupo ? 'Entrar no grupo do WhatsApp' : 'Confirmar no WhatsApp'}</a>
          </div>
        ) : (
          <form onSubmit={enviar} className="space-y-3 px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5">
            <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} />
            <input required minLength={2} className="field" placeholder="Seu nome" value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} autoComplete="name" />
            <input required type="tel" inputMode="tel" className="field" placeholder="WhatsApp com DDD" value={f.whatsapp} onChange={(e) => setF({ ...f, whatsapp: e.target.value })} autoComplete="tel" />

            <div className="flex items-center justify-between gap-3 rounded-2xl bg-mist p-3 pl-4">
              <span className="text-sm font-semibold">Quantas pessoas vêm<br className="sm:hidden" /> com você (contando você)?</span>
              <div className="flex shrink-0 items-center gap-2">
                <button type="button" onClick={() => setF((x) => { const p = Math.max(1, x.pessoas - 1); return { ...x, pessoas: p, criancas: Math.min(x.criancas, p) } })} className="grid h-11 w-11 place-items-center rounded-full bg-white shadow-sm" aria-label="Menos pessoas"><Minus size={18} /></button>
                <span className="w-7 text-center font-display text-xl font-extrabold">{f.pessoas}</span>
                <button type="button" onClick={() => setF((x) => ({ ...x, pessoas: Math.min(30, x.pessoas + 1) }))} className="grid h-11 w-11 place-items-center rounded-full bg-white shadow-sm" aria-label="Mais pessoas"><Plus size={18} /></button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl bg-mist p-3 pl-4">
              <span className="text-sm font-semibold">Dessas, quantas<br className="sm:hidden" /> são crianças?</span>
              <div className="flex shrink-0 items-center gap-2">
                <button type="button" onClick={() => setF((x) => ({ ...x, criancas: Math.max(0, x.criancas - 1) }))} className="grid h-11 w-11 place-items-center rounded-full bg-white shadow-sm" aria-label="Menos crianças"><Minus size={18} /></button>
                <span className="w-7 text-center font-display text-xl font-extrabold">{f.criancas}</span>
                <button type="button" onClick={() => setF((x) => ({ ...x, criancas: Math.min(x.pessoas, x.criancas + 1) }))} disabled={f.criancas >= f.pessoas} className="grid h-11 w-11 place-items-center rounded-full bg-white shadow-sm disabled:opacity-40" aria-label="Mais crianças"><Plus size={18} /></button>
              </div>
            </div>
            {f.pessoas > 1 && (
              <p className="-mt-1 text-center text-xs font-semibold text-ink/50">
                {adultos} {adultos === 1 ? 'adulto' : 'adultos'} e {f.criancas} {f.criancas === 1 ? 'criança' : 'crianças'}
              </p>
            )}

            <div className="grid grid-cols-3 gap-2">
              {['Membro', 'Visitante', 'Primeira vez'].map((p) => (
                <button key={p} type="button" onClick={() => setF({ ...f, perfil: p })} className={`min-h-[44px] rounded-xl text-sm font-semibold transition ${f.perfil === p ? 'bg-ink text-white' : 'bg-mist text-ink/70'}`}>
                  {p}
                </button>
              ))}
            </div>
            <input className="field" placeholder="Observação (opcional)" value={f.observacao} onChange={(e) => setF({ ...f, observacao: e.target.value })} maxLength={500} />

            {erro && (
              <p className="rounded-xl bg-brand-soft p-3 text-sm text-brand-dark">
                {erro} <a href={waLink(site.whatsapp, mensagem)} className="font-bold underline">Abrir WhatsApp</a>
              </p>
            )}
            <button className="btn-red w-full" disabled={estado === 'enviando'}>
              {estado === 'enviando' ? <Loader2 size={18} className="animate-spin" /> : <Check size={18} />} Sim, eu vou!
            </button>
            <button type="button" onClick={v.fechar} className="w-full py-1 text-sm font-medium text-ink/45 hover:text-ink">Agora não</button>
          </form>
        )}
      </div>
    </div>
  )
}
