import fs from 'node:fs'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore } from 'firebase-admin/firestore'

export const lerJson = (arq) => JSON.parse(fs.readFileSync(new URL(arq, import.meta.url), 'utf8').replace(/^\uFEFF/, ''))

export function abrirBanco() {
  let c
  try { c = lerJson('./config.json') } catch {
    console.log('Falta o config.json (ou ele tem erro de formato). Copie o config.exemplo.json e preencha.')
    process.exit(1)
  }
  initializeApp({ projectId: c.projeto })
  return { db: getFirestore(), congregacao: c.congregacao }
}
