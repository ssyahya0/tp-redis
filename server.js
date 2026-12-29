import express from 'express'
import { MongoClient } from 'mongodb'
import { createClient } from 'redis'

const app = express()
const mongo = new MongoClient('mongodb://127.0.0.1:27017')
const redis = createClient()
redis.on('error', console.error)

await mongo.connect()
await redis.connect()
const produits = mongo.db('tp_redis').collection('products')

async function importer(req, res) {
  const reponse = await fetch('https://dummyjson.com/products?limit=0')
  if (!reponse.ok) return res.status(502).json({ erreur: 'Import impossible' })
  const donnees = await reponse.json()
  let ajoutes = 0

  for (const produit of donnees.products) {
    const existe = await produits.findOne({ id: produit.id })
    if (!existe) {
      await produits.insertOne({ _id: produit.id, ...produit })
      ajoutes++
    }
  }

  if (ajoutes > 0) {
    const pages = await redis.keys('tp_redis:/products*')
    if (pages.length > 0) await redis.del(pages)
  }

  res.json({ ajoutes, total: await produits.countDocuments() })
}

app.get('/seed/products', importer)
app.post('/seed/products', importer)

app.get('/products', async (req, res) => {
  const debut = performance.now()
  const limit = Number(req.query.limit ?? 10)
  const skip = Number(req.query.skip ?? 0)
  if (!Number.isInteger(limit) || limit < 1 || !Number.isInteger(skip) || skip < 0) {
    return res.status(400).json({ erreur: 'Pagination incorrecte' })
  }

  const cle = 'tp_redis:' + req.originalUrl
  const resultat = await redis.get(cle)
  let page
  if (resultat) {
    page = JSON.parse(resultat)
  } else {
    const products = await produits.find().sort({ id: 1 }).skip(skip).limit(limit).toArray()
    const total = await produits.countDocuments()
    page = { products, total, limit, skip }
    await redis.setEx(cle, 60, JSON.stringify(page))
  }

  const duration = performance.now() - debut
  res.set('Cache-Control', 'no-store')
  res.json({ ...page, cache: resultat ? 'HIT' : 'MISS', duration })
})

app.listen(3000)
