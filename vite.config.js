export default {
  base: './',
  optimizeDeps: { entries: ['index.html'] },
  server: { watch: { ignored: ['**/venv/**','**/models/**'] } }
}
