export default {
  optimizeDeps: { entries: ['index.html'] },
  server: { watch: { ignored: ['**/venv/**','**/models/**'] } }
}
