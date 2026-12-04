import { useEffect, useMemo, useState } from 'react'
import { Check, Download, Loader2, MessageCircle, Save, Search, Trash2, Users } from 'lucide-react'
import { supabase } from './client'
import { waLink } from '../lib/utils'
import { hojeISO } from '../lib/dinheiro'
import { DEFAULT_VIRADA } from '../lib/defaults'
import { Panel, Toast, useToast } from './Crud'

const fone = (w = '') => (w.replace(/\D/g, '').length <= 11 ? `55${w}` : w)

function csv(rows) {
  const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`
  const linhas = [
    ['Nome', 'WhatsApp', 'Total de pessoas', 'Adultos', 'Crianças', 'Perfil', 'Observação', 'Confirmou no WhatsApp', 'Data da confirmação'],
    ...rows.map((r) => [r.nome, r.whatsapp, r.pessoas, r.pessoas - r.criancas, r.criancas, r.perfil, r.observacao, r.confirmado_whatsapp ? 'Sim' : 'Não', new Date(r.created_at).toLocaleString('pt-BR', { timeZone: 'America/Cuiaba' })]),
    [],
    ['Total de confirmações', rows.length],
    ['Total de pessoas', rows.reduce((s, r) => s + r.pessoas, 0)],
    ['Adultos', rows.reduce((s, r) => s + r.pessoas - r.criancas, 0)],
    ['Crianças', rows.reduce((s, r) => s + r.criancas, 0)],
  ]
  const txt = '﻿' + linhas.map((l) => l.map(esc).join(';')).join('\r\n')
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })), download: `culto-da-virada-${hojeISO()}.csv` })
  a.click()
}

function Config({ onSalvo }) {
  const [v, setV] = useState(null)
  const [salvando, setSalvando] = useState(false)
  useEffect(() => {
    supabase.from('settings').select('value').eq('key', 'virada').maybeSingle().then(({ data }) => setV({ ...DEFAULT_VIRADA, ...(data?.value || {}) }))
  }, [])
  async function salvar(e) {
    e.preventDefault()
    setSalvando(true)
    const { error } = await supabase.from('settings').upsert({ key: 'virada', value: v, updated_at: new Date().toISOString() })
    setSalvando(false)
    onSalvo(error ? 'Erro ao salvar' : 'Salvo! Já está no site.')
  }
  if (!v) return null
  return (
    <form onSubmit={salvar} className="rounded-3xl bg-white p-5 shadow-sm sm:p-6">
      <h2 className="font-display font-extrabold uppercase">Faixa e pop-up no site</h2>
      <label className="mt-4 flex cursor-pointer items-center gap-3 rounded-2xl bg-mist p-4">
        <input type="checkbox" checked={v.ativo} onChange={(e) => setV({ ...v, ativo: e.target.checked })} className="h-6 w-6 accent-brand" />
        <span className="text-sm font-semibold">Mostrar a faixa no topo e o pop-up no site</span>
      </label>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label><span className="mb-1 block text-sm font-semibold">Data do culto</span><input type="date" className="field" value={v.data} onChange={(e) => setV({ ...v, data: e.target.value })} /></label>
        <label><span className="mb-1 block text-sm font-semibold">Horário (opcional)</span><input type="time" className="field" value={v.horario} onChange={(e) => setV({ ...v, horario: e.target.value })} /></label>
        <label className="sm:col-span-2"><span className="mb-1 block text-sm font-semibold">Link do grupo do WhatsApp (para onde a pessoa vai depois de confirmar)</span><input className="field" placeholder="https://chat.whatsapp.com/..." value={v.grupo || ''} onChange={(e) => setV({ ...v, grupo: e.target.value.trim().split('?')[0] })} /></label>
        <label className="sm:col-span-2"><span className="mb-1 block text-sm font-semibold">Título</span><input className="field" value={v.titulo} onChange={(e) => setV({ ...v, titulo: e.target.value })} /></label>
        <label className="sm:col-span-2"><span className="mb-1 block text-sm font-semibold">Texto do convite</span><textarea rows={3} className="field" value={v.texto} onChange={(e) => setV({ ...v, texto: e.target.value })} /></label>
      </div>
      <p className="mt-2 text-xs text-ink/50">A faixa e o pop-up somem sozinhos depois da data do culto.</p>
      <button className="btn-red mt-4 w-full sm:w-auto" disabled={salvando}>{salvando ? <Loader2 size={18} className="animate-spin" /> : <Save size={18} />} Salvar</button>
    </form>
  )
}

export default function ViradaAdmin() {
  const [rows, setRows] = useState(null)
  const [busca, setBusca] = useState('')
  const [toast, showToast] = useToast()

  const load = () => supabase.from('virada_confirmacoes').select('*').order('created_at', { ascending: false }).then(({ data }) => setRows(data || []))
  useEffect(() => { load() }, [])

  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return (rows || []).filter((r) => !q || r.nome.toLowerCase().includes(q) || r.whatsapp.includes(q))
  }, [rows, busca])
  const pessoas = (rows || []).reduce((s, r) => s + r.pessoas, 0)
  const criancas = (rows || []).reduce((s, r) => s + r.criancas, 0)

  async function ajustarCriancas(r, delta) {
    const n = Math.min(r.pessoas, Math.max(0, r.criancas + delta))
    if (n === r.criancas) return
    setRows(rows.map((x) => (x.id === r.id ? { ...x, criancas: n } : x)))
    await supabase.from('virada_confirmacoes').update({ criancas: n }).eq('id', r.id)
  }

  async function marcar(r) {
    setRows(rows.map((x) => (x.id === r.id ? { ...x, confirmado_whatsapp: !x.confirmado_whatsapp } : x)))
    await supabase.from('virada_confirmacoes').update({ confirmado_whatsapp: !r.confirmado_whatsapp }).eq('id', r.id)
  }
  async function remover(r) {
    if (!confirm(`Remover a confirmação de ${r.nome}?`)) return
    await supabase.from('virada_confirmacoes').delete().eq('id', r.id)
    showToast('Removido')
    load()
  }

  return (
    <Panel titulo="Culto da Virada" ajuda="Quem confirmou presença pelo site. Exporte a planilha para enviar ao pessoal da igreja." acao={<button onClick={() => csv(rows || [])} className="btn-red"><Download size={18} /> Exportar planilha</button>}>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl bg-ink p-4 text-white">
          <p className="text-xs font-semibold uppercase tracking-wider text-white/50">Confirmações</p>
          <p className="mt-1 font-display text-3xl font-extrabold">{rows ? rows.length : '…'}</p>
        </div>
        <div className="rounded-2xl bg-brand p-4 text-white">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-white/80"><Users size={14} /> Pessoas</p>
          <p className="mt-1 font-display text-3xl font-extrabold">{rows ? pessoas : '…'}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink/45">Adultos</p>
          <p className="mt-1 font-display text-3xl font-extrabold">{rows ? pessoas - criancas : '…'}</p>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink/45">Crianças</p>
          <p className="mt-1 font-display text-3xl font-extrabold">{rows ? criancas : '…'}</p>
        </div>
      </div>

      <label className="relative mt-4 block">
        <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-ink/40" />
        <input className="field pl-11" placeholder="Buscar por nome ou WhatsApp" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </label>

      {rows === null ? (
        <Loader2 className="mt-4 animate-spin text-ink/40" />
      ) : lista.length === 0 ? (
        <p className="mt-4 rounded-2xl bg-white p-6 text-ink/50">Nenhuma confirmação ainda.</p>
      ) : (
        <ul className="mt-4 space-y-2">
          {lista.map((r) => (
            <li key={r.id} className="rounded-2xl bg-white p-4 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold">{r.nome} <span className="font-normal text-ink/50">· {r.pessoas} {r.pessoas === 1 ? 'pessoa' : 'pessoas'}{r.criancas > 0 && ` (${r.pessoas - r.criancas} ${r.pessoas - r.criancas === 1 ? 'adulto' : 'adultos'}, ${r.criancas} ${r.criancas === 1 ? 'criança' : 'crianças'})`}</span></p>
                  <p className="text-sm text-ink/55">{r.whatsapp} · {r.perfil} · {new Date(r.created_at).toLocaleString('pt-BR', { timeZone: 'America/Cuiaba', dateStyle: 'short', timeStyle: 'short' })}</p>
                  {r.observacao && <p className="mt-1 text-sm text-ink/70">“{r.observacao}”</p>}
                </div>
                <button onClick={() => remover(r)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-ink/30 hover:bg-brand-soft hover:text-brand" aria-label="Remover"><Trash2 size={17} /></button>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-mist py-0.5 pl-3 pr-0.5 text-xs font-bold text-ink/70">
                  Crianças
                  <button onClick={() => ajustarCriancas(r, -1)} className="grid h-7 w-7 place-items-center rounded-full hover:bg-white" aria-label="Menos crianças">−</button>
                  <span className="w-4 text-center">{r.criancas}</span>
                  <button onClick={() => ajustarCriancas(r, 1)} className="grid h-7 w-7 place-items-center rounded-full hover:bg-white" aria-label="Mais crianças">+</button>
                </span>
                <button onClick={() => marcar(r)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold ${r.confirmado_whatsapp ? 'bg-emerald-600 text-white' : 'border border-ink/15 text-ink/60'}`}>
                  <Check size={14} /> {r.confirmado_whatsapp ? 'Confirmou no WhatsApp' : 'Marcar: confirmou no WhatsApp'}
                </button>
                <a href={waLink(fone(r.whatsapp), `Olá, ${r.nome.split(' ')[0]}! Aqui é da IBN Rondonópolis. Recebemos sua confirmação para o Culto da Virada. Te esperamos! 🙌`)} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-3 py-1.5 text-xs font-bold text-white">
                  <MessageCircle size={14} /> WhatsApp
                </a>
              </div>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-6"><Config onSalvo={showToast} /></div>
      <Toast msg={toast} />
    </Panel>
  )
}
