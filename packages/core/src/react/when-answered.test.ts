import { expect, it, vi } from 'vitest';
import { whenAnswered } from './when-answered';

const settled = () => new Promise((resolve) => setTimeout(resolve));

it('hands on what the server answers', async () => {
  const take = vi.fn();
  const refused = vi.fn();

  whenAnswered(Promise.resolve('Dune'), take, refused);
  await settled();

  expect(take).toHaveBeenCalledExactlyOnceWith('Dune');
  expect(refused).not.toHaveBeenCalled();
});

it('hands on why the server refused', async () => {
  const take = vi.fn();
  const refused = vi.fn();
  const reason = new Error('no such title');

  whenAnswered(Promise.reject(reason), take, refused);
  await settled();

  expect(refused).toHaveBeenCalledExactlyOnceWith(reason);
  expect(take).not.toHaveBeenCalled();
});

it('says nothing of an answer nobody waits for any more', async () => {
  const take = vi.fn();
  const refused = vi.fn();

  whenAnswered(Promise.resolve('Dune'), take, refused)();
  whenAnswered(Promise.reject(new Error('no such title')), take, refused)();
  await settled();

  expect(take).not.toHaveBeenCalled();
  expect(refused).not.toHaveBeenCalled();
});

it('keeps a refusal nobody asked about to itself', async () => {
  const take = vi.fn();

  whenAnswered(Promise.reject(new Error('no such title')), take);
  await settled();

  expect(take).not.toHaveBeenCalled();
});
