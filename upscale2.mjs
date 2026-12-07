import sharp from 'file:///C:/Users/user/Downloads/Compressed/tunisia-wnt/node_modules/.pnpm/sharp@0.34.5/node_modules/sharp/lib/index.js'
await sharp('C:/Users/user/AppData/Local/Temp/opencode/lineup_russia.jpg')
  .resize({ width: 2400, kernel: 'lanczos3' })
  .grayscale()
  .normalize()
  .sharpen({ sigma: 1.5 })
  .png()
  .toFile('C:/Users/user/AppData/Local/Temp/opencode/lineup_russia_big.png')
console.log('upscaled')
