/** The answer shows at once and its save runs behind it (065 C5). `act` returns how to take it back. */
export async function actThenSave<T>(act: () => () => void, save: () => Promise<T>): Promise<T> {
  const undo = act();
  try {
    return await save();
  } catch (e) {
    undo();
    throw e;
  }
}
