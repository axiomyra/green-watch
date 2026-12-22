# Green Watch

Finds and measures lost forest between two satellite-style images using NDVI. Plain JavaScript, no libraries.

**Try it:** https://axiomyra.github.io/green-watch/

## Use it in your code

```js
const { scenes, findLoss } = require('./green-watch.js');

const { before, after, size } = scenes(); // or your own red and near infrared bands
const { patches } = findLoss(before, after, size, { metres: 10 });
patches.forEach(p => console.log(p.hectares, 'hectares at', p.x, p.y));
```

## Test it

```
node test.js
```

In the tests, over 20 made-up areas, it found 242 of 243 cleared hectares, with no false alarms on areas where nothing was cleared. All test data is made up.

## Limits

The images are made up, so these results will be better than on real ones. Real satellite images also have clouds, shadows, seasons and small shifts between dates, which this demo does not handle.

## Licence

MIT. Made by [Axiomyra](https://www.axiomyra.workers.dev).
