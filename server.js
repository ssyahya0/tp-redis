import express from 'express'
import { MongoClient } from 'mongodb'
import { createClient } from 'redis'

const app = express()
const mongo = new MongoClient(process.env.MONGO_URL || 'mongodb://127.0.0.1:27017')
const redis = createClient({ url: process.env.REDIS_URL || 'redis://127.0.0.1:6379' })
redis.on('error', erreur => console.error(erreur.message))

await mongo.connect()
await redis.connect()
const produits = mongo.db('tp_redis').collection('products')
await produits.createIndex({ id: 1 }, { unique: true })

// Ajouter seulement les produits absents de MongoDB.
async function importer(req, res) {
  const reponse = await fetch('https://dummyjson.com/products?limit=0')
  if (!reponse.ok) return res.status(502).json({ erreur: 'Import impossible' })

  const { products } = await reponse.json()
  let ajoutes = 0
  for (const produit of products) {
    const resultat = await produits.updateOne(
      { id: produit.id },
      { $setOnInsert: produit },
      { upsert: true }
    )
    ajoutes += resultat.upsertedCount
  }

  // Les anciennes pages expirent toutes seules au bout de 60 secondes.
  if (ajoutes > 0) await redis.incr('produits:version')
  res.json({ ajoutes, total: await produits.countDocuments() })
}

app.get('/seed/products', importer)
app.post('/seed/products', importer)

app.get('/products', async (req, res) => {
  const debut = performance.now()
  const limit = Number(req.query.limit ?? 10)
  const skip = Number(req.query.skip ?? 0)

  if (!Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(skip) || skip < 0) {
    return res.status(400).json({ erreur: 'Entiers attendus : limit > 0 et skip >= 0' })
  }

  const version = await redis.get('produits:version') || '0'
  const cle = `/products?limit=${limit}&skip=${skip}:v${version}`
  const valeur = await redis.get(cle)
  let page

  if (valeur) {
    page = JSON.parse(valeur)
  } else {
    const products = await produits.find().sort({ id: 1 }).skip(skip).limit(limit).toArray()
    const total = await produits.countDocuments()
    page = { products, total, limit, skip }
    await redis.set(cle, JSON.stringify(page), { EX: 60 })
  }

  const duration = Number((performance.now() - debut).toFixed(3))
  res.set('Cache-Control', 'no-store')
  res.json({ ...page, cache: valeur ? 'HIT' : 'MISS', duration })
})

app.use((erreur, req, res, next) => {
  console.error(erreur.message)
  res.status(500).json({ erreur: 'Requête impossible' })
})

app.listen(process.env.PORT || 3000)
