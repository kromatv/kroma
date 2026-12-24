import {
  DataTexture,
  HalfFloatType,
  DataUtils,
  LinearFilter,
  RGBAFormat,
  UniformsLib,
} from 'three';

const SIDE = 16;
const LEAST = -0.3;
const SPAN = 2;

/** How a rough surface gathers the light of a rectangle, by how rough it is and how flat it is
 *  seen: two tables of three.js, 16 to a side instead of 64. */
const LOBES =
  'piYrJqYmKyimJisspiYrMqYmKzqmJStEpiUrT6YlKlymJCprpiQqeaYkKoemJCmUpiQpn6YlKKimJSevpiYntaQmNiakJjYo' +
  'pCY2LKQlNjKkJDY6pCM2Q6QhNk+kIDZcpB81aqQeNXikHjSGpR8yk6UgMJ+lIi2opSQqr6YmJ7WgJkEmoCZBKKAlQSygJEEx' +
  'oCJBOaAgQUOgHkFOoBxAWqEaQGiiGT93ohg9haMZOpKkGzaepB4yqKUiLa+mJSi1miZLJpomSyiaJUssmiNLMZohSzibHktB' +
  'mxtLTJsYS1icFUpmnhRJdKATRoKiFEKQoxc8naQbNqekIC+vpSQptZMmVCaTJlQokyRUK5MiVDCTH1Q3kxxUQJQYVEqVFFRV' +
  'lhFTY5oPUnGdDk9/oBBKjaITQpujGDqmpB4yr6UkKbWKJlsmiiVbKIokWyuKIVsvih5bNooaWz6LFltHjRJbUpAOW1+UC1pt' +
  'mQpXfJ0MUYqgD0iYohU+paMcNK+lJCq2fyZhJn8lYSh/JGEqfyFhLoAdYTSAGWE7gRRhRIMPYk6IC2JajghiaJQHX3eZCFiH' +
  'ngxOlqESQqOiGjaupSMrtnQmZCZ0JWQndCNkKnQhZC10HWUydRhlOXYTZUF5DmdKfwloVoYGaGSOBGVzlQVeg5sJU5OfEEai' +
  'ohk4rqUjK7doJmYmaCVmJ2gjZiloIGYsaB1mMWkYZzZrE2c9bg1pRnUIbFF9BG1fhwJqbpADY3+YB1eQnQ5JoKEXOq6kIiy3' +
  'WyZlJlslZSdbI2UpXCFlK1wdZS9dGGYzXxNnOWMOakJrCG5MdQRwWYABbmqLAmZ7lAZbjZsNTJ6gFjyupCIsuU8mYiZPJWIn' +
  'TyRiKE8hYipQHWItURljMVMUZTZZD2o9YQluSGwEcVV5AXBlhQFpeJAFXYuZC06dnxU9rqQhLbpDJlwmQyVcJ0MkXChEIVwp' +
  'RB5cK0UaXi5IFmEzTxBnOVgKbUNkBXBRcQFwYX8Ba3SMBF+IlgtPnJ0UPq+jIS28OSZTJjkmUyc5JFMnOSJUKDofVCo7HFcs' +
  'PxhcMEYSYzZPDGlAXAduTWoDbl56AmpxiANghZQKUZucFD+woyEtvzAmSCYwJkgmMCVIJzAjSScxIUooMx5OKjcaVS0+FV0z' +
  'Rw9kPFQJaUpjBWpbdANnb4QFXoWRClGcmxJAs6MgLsQqJjsmKiY7JiolOyYqJDwnKyNAJy0gRikxHU0sNxhUMUESXDpNDGJH' +
  'XQdlWG4FZG6ABlyGjwxPoJoVP7qjIy3NJyYsJicmLCYnJi4mJyUxJigkNicqIjsoLR9BKzIbSC86FlA3RhBYQ1UKXVRnBl9q' +
  'egVbhI0IUaSaEEHFox4v36YmJiamJiYmpiYmJqYmJiamJiYmpCYmJqEmJiadJiYnmCYmMJAmJj+GJiZPeyYmX3AmJm9kJiZ/' +
  'WiYmj1EmJqCmJiYmpiYmJqYmJiamJiYmpiYmJqQmJiahJiYnniYmK5gmJjOQJiY/hiYmT3smJl9wJiZvZCYmf1omJo9RJiag' +
  'piYmJqYmJiamJiYmpiYmJqYmJiakJiYmoSYmKZ4mJi6YJiY2kCYmQYYmJk97JiZfcCYmb2UmJn9aJiaPUSYmoKYmJiamJiYm' +
  'piYmJqYmJiamJiYmpCYmJ6EmJiqdJiYwlyYmOI8mJkOGJiZQeyYmX3AmJm9lJiZ/WyYmj1ImJqCmJiYmpiYmJqYmJiamJiYm' +
  'piYmJqQmJiihJiYsnSYmMpcmJjqPJiZEhiYmUXsmJl9wJiZvZSYmf1smJo9SJiagpiYmJqYmJiamJiYmpiYmJqUmJiekJiYq' +
  'oSYmLpwmJjSXJiY8jiYmRoUmJlJ7JiZgcCYmb2YmJn9cJiaPVCYmoKYmJiamJiYmpiYmJqYmJialJiYopCYmK6EmJjCcJiY2' +
  'liYmPo4mJkiFJiZTeyYmYHEmJm9nJiZ/XSYmj1UmJqCmJiYmpiYmJqYmJiamJiYnpSYmKaMmJi2hJiYymyYmOJUmJkGNJiZK' +
  'hCYmVXsmJmFxJiZwaCYmf18mJo9XJiagpiYmJqYmJiamJiYmpicmJ6UnJiqjJyYuoCcmNJsnJjuUJyZDjCcmTIQnJld7JyZj' +
  'ciYmcGkmJn9hJiaPWSYmoKYnJiamJyYmpicmJqUnJiikJyYroicmMJ8nJjaaJyY9kycmRYsnJk6EJyZZfCcmZHMnJnFrJyaA' +
  'YyYmj1smJqCmKCYmpigmJqYoJielKCYppCgmLaEpJjKeKCY4mSgmP5IoJkiLKCZRgycmW30nJmZ1JyZybicmgGYnJo9fJyag' +
  'pismJqYrJiamKyYopSsmK6MrJi+gKyY1nCsmO5cqJkKRKSZKiykmU4QoJl1+KCZoeCcmc3EnJoFqJyaQYycmoKYyJiamMiYn' +
  'pTImKaQyJiyiMSYxnjAmN5kuJj6VLSZFkCsmTYwqJlaHKSZggSgmansoJnV1KCaCcCcmkGknJqCmPyYmpj8mJ6U/JiqjPiYv' +
  'nzsmNJo3JjuWNCZCkzEmSZAuJlGOLCZaiysmY4YqJm2CKSZ4fCgmg3coJpBxKCagplomJqZZJiikVyYtn1ImMplKJjmVQiY/' +
  'lDwmR5M2Jk6TMyZWkjAmX5EuJmiOLCZxiysme4cqJoaDKSaSfykmoKaLJieihiYsmXcmMpVnJjmWWiZAl08mR5hFJk+ZPiZX' +
  'mTkmX5k1JmeZMiZwmTAmeZguJoKXLSaLlSwmlZQrJqA=';

function table(numbers: readonly number[]): DataTexture {
  const texture = new DataTexture(
    new Uint16Array(numbers.map((byte) => DataUtils.toHalfFloat((byte / 255) * SPAN + LEAST))),
    SIDE,
    SIDE,
    RGBAFormat,
    HalfFloatType,
  );
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

let isThere = false;

/** Gives three.js what it needs for a RectAreaLight. */
export function readLobes(): void {
  if (isThere) {
    return;
  }
  isThere = true;
  const numbers = Array.from(atob(LOBES), (letter) => letter.codePointAt(0) ?? 0);
  const [first, second] = [
    table(numbers.slice(0, numbers.length / 2)),
    table(numbers.slice(numbers.length / 2)),
  ];
  Object.assign(UniformsLib, {
    LTC_FLOAT_1: first,
    LTC_FLOAT_2: second,
    LTC_HALF_1: first,
    LTC_HALF_2: second,
  });
}
