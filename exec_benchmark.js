const { runClt1mUnicornBenchmark } = require('./dist/server/runClt1mUnicornBenchmark');
runClt1mUnicornBenchmark().then(() => {
  console.log('BENCHMARK COMPLETED SUCCESSFULLY');
}).catch(err => {
  console.error('BENCHMARK ERROR:', err);
});
