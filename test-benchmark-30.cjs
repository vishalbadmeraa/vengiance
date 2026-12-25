// VENGIANCE 30-Test Benchmark
// Tests audio(10), image(10), video(5), game(5)
const { generate } = require('./generate.js')
const fs = require('fs')
const path = require('path')

const outDir = 'test-output-30'
if (!fs.existsSync(outDir)) fs.mkdirSync(outDir)

const results = []

function test(label, type, prompt, opts) {
  try {
    const result = generate(type, prompt, opts || {})
    const ext = result.format === 'wav' ? 'wav' : result.format
    const name = prompt.replace(/[^a-z0-9]/gi, '-').substring(0, 30)
    const fname = path.join(outDir, `${type}-${name}.${ext}`)
    fs.writeFileSync(fname, Buffer.from(result.data))
    // Verify header
    const buf = fs.readFileSync(fname)
    let valid = false
    if (type === 'audio') valid = buf[0] === 0x52 && buf[1] === 0x49 // RIFF
    else if (type === 'image') valid = buf[0] === 0x89 && buf[1] === 0x50 // PNG
    else if (type === 'video') valid = buf[0] === 0x47 && buf[1] === 0x49 // GIF
    else if (type === 'game') valid = buf[0] === 0x3C && buf.toString('utf-8', 0, 15).includes('<!') // HTML
    const sizeKB = (buf.length / 1024).toFixed(1)
    results.push({ label, type, prompt, file: fname, sizeKB, valid, status: valid ? 'PASS' : 'FAIL' })
    console.log(`${valid ? '✅' : '❌'} ${type} | ${label.padEnd(35)} | ${sizeKB}KB | ${valid ? 'PASS' : 'FAIL'}`)
  } catch (e) {
    results.push({ label, type, prompt, file: '', sizeKB: 0, valid: false, status: 'ERROR', error: e.message })
    console.log(`❌ ${type} | ${label.padEnd(35)} | ERROR: ${e.message}`)
  }
}

console.log('='.repeat(80))
console.log('VENGIANCE 30-Test Benchmark')
console.log('='.repeat(80))
console.log('')

// ─── Audio (10 tests) ─────────────────────────────────────────
console.log('── Audio Tests ──')
test('Cat meow', 'audio', 'cat meow')
test('Explosion boom', 'audio', 'explosion boom')
test('Bird chirping', 'audio', 'bird chirp')
test('Rain storm', 'audio', 'rain storm')
test('Wind gust', 'audio', 'wind gust')
test('Footsteps walking', 'audio', 'footsteps walking')
test('Laser zap', 'audio', 'laser zap')
test('Bell chime', 'audio', 'bell chime')
test('Kick drum', 'audio', 'kick drum 808')
test('Snare hit', 'audio', 'snare rim shot')
test('Crash cymbal', 'audio', 'crash splash')
test('Water bubble', 'audio', 'water bubble drip')
test('Suspenseful', 'audio', 'suspense thriller')
test('Happy upbeat', 'audio', 'happy cheerful')
test('Sad melancholy', 'audio', 'sad gloomy')
test('Epic heroic', 'audio', 'epic heroic')
test('Ambient calm', 'audio', 'ambient calm peaceful')
test('Tone 440Hz', 'audio', 'tone 440 hz')
test('Noise static', 'audio', 'noise static')
test('FM synth wobble', 'audio', 'fm synth wobble')

// ─── Image (10 tests) ─────────────────────────────────────────
console.log('')
console.log('── Image Tests ──')
test('Red circle', 'image', 'red circle')
test('Blue star', 'image', 'blue star')
test('Cat with balls', 'image', 'cat playing with balls')
test('House scene', 'image', 'house cottage')
test('Red car', 'image', 'red car vehicle')
test('Face portrait', 'image', 'face portrait person')
test('Tree forest', 'image', 'tree forest')
test('Flower garden', 'image', 'flower garden rose')
test('Mountain sunset', 'image', 'mountain landscape sunset')
test('Ocean underwater', 'image', 'ocean underwater beach')
test('City skyline', 'image', 'city skyline neon')
test('Snow winter', 'image', 'snow winter snowman')

// ─── Video (5 tests) ──────────────────────────────────────────
console.log('')
console.log('── Video Tests ──')
test('Bouncing ball', 'video', 'bouncing ball')
test('Wave animation', 'video', 'wave sine')
test('Particles', 'video', 'particles sparkle')
test('Color cycle', 'video', 'rainbow color cycle')
test('Ad commercial', 'video', 'ad sponsor commercial fun')
test('Movie trailer', 'video', 'movie trailer cinematic')
test('UGC review', 'video', 'ugc review testimonial')

// ─── Game (5 tests) ───────────────────────────────────────────
console.log('')
console.log('── Game Tests ──')
test('Pong game', 'game', 'pong')
test('Breakout', 'game', 'breakout classic')
test('Space shooter', 'game', 'space shooter')
test('Snake game', 'game', 'snake')
test('Platformer', 'game', 'platformer mario')

// ─── Summary ──────────────────────────────────────────────────
console.log('')
console.log('='.repeat(80))
const pass = results.filter(r => r.status === 'PASS').length
const fail = results.filter(r => r.status !== 'PASS').length
console.log(`Results: ${pass} PASS / ${fail} FAIL / ${results.length} Total`)
console.log(`Success Rate: ${(pass / results.length * 100).toFixed(1)}%`)
console.log('')

if (fail > 0) {
  console.log('Failures:')
  results.filter(r => r.status !== 'PASS').forEach(r => {
    console.log(`  ❌ ${r.type} | ${r.label} | ${r.error || 'header check failed'}`)
  })
} else {
  console.log('All tests PASSED!')
}
