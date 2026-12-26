import app from './app.js'

const port = Number(process.env.PORT ?? 3001)
if (!Number.isInteger(port) || port < 1 || port > 65535) {
  throw new Error('PORT deve ser uma porta entre 1 e 65535.')
}

app.listen(port, '127.0.0.1', (error) => {
  if (error) {
    console.error(`Não foi possível iniciar a API na porta ${port}.`)
    process.exitCode = 1
    return
  }
  console.info(`API disponível em http://127.0.0.1:${port}/api/health`)
})
