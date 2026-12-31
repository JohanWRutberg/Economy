/** Förnamn, eller användarnamn när två heter likadant. */
export function shortNames(people: { name: string; username: string }[]) {
  const first = people.map((p) => p.name.trim().split(/\s+/)[0]);
  return people.map((p, i) => (first.filter((f) => f.toLowerCase() === first[i].toLowerCase()).length > 1 ? `@${p.username}` : first[i]));
}
