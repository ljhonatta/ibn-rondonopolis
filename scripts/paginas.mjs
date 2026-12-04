// Depois do build: cria páginas de divulgação com prévia própria no WhatsApp/Instagram
// (o GitHub Pages serve dist/virada/index.html em ibnrondonopolis.com/virada).
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const base = readFileSync('dist/index.html', 'utf8')
const SITE = 'https://ibnrondonopolis.com'

const paginas = [
  {
    caminho: 'virada',
    titulo: 'Culto da Virada 2027 | IBN Rondonópolis',
    descricao: '31 de dezembro, a partir das 22h. Rua José Barriga, 3025, Jardim Gramado. Confirme sua presença e venha com a sua família!',
    imagem: `${SITE}/img/virada.jpg?v=1`,
    largura: 900,
    altura: 1125,
  },
]

for (const p of paginas) {
  const html = base
    .replace(/<title>[^<]*<\/title>/, `<title>${p.titulo}</title>`)
    .replace(/(<meta name="description" content=")[^"]*/, `$1${p.descricao}`)
    .replace(/(<meta property="og:title" content=")[^"]*/, `$1${p.titulo}`)
    .replace(/(<meta property="og:description" content=")[^"]*/, `$1${p.descricao}`)
    .replace(/(<meta property="og:url" content=")[^"]*/, `$1${SITE}/${p.caminho}`)
    .replace(/(<meta property="og:image" content=")[^"]*/, `$1${p.imagem}`)
    .replace(/(<meta property="og:image:width" content=")[^"]*/, `$1${p.largura}`)
    .replace(/(<meta property="og:image:height" content=")[^"]*/, `$1${p.altura}`)
    .replace(/(<meta property="og:image:alt" content=")[^"]*/, `$1${p.titulo}`)
    .replace(/(<link rel="canonical" href=")[^"]*/, `$1${SITE}/${p.caminho}`)
  mkdirSync(`dist/${p.caminho}`, { recursive: true })
  writeFileSync(`dist/${p.caminho}/index.html`, html)
  console.log(`página /${p.caminho} criada`)
}
