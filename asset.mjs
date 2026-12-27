import * as T from "three";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const wicket = new T.Group();
wicket.name = "Wicket";
for (const x of [-0.095, 0, 0.095]) {
  const post = new T.Mesh(
    new T.CylinderGeometry(0.019, 0.019, 0.711, 12),
    new T.MeshStandardMaterial({ color: 0xffda72 }),
  );
  post.position.set(x, 0.3555, 0);
  wicket.add(post);
}
for (const x of [-0.0475, 0.0475]) {
  const bail = new T.Mesh(
    new T.CylinderGeometry(0.009, 0.009, 0.106, 12),
    new T.MeshStandardMaterial({ color: 0xffffff }),
  );
  bail.position.set(x, 0.72, 0);
  bail.rotation.z = Math.PI / 2;
  wicket.add(bail);
}
wicket.updateMatrixWorld(true);
const json = JSON.stringify(wicket.toJSON());
const imported = new T.ObjectLoader().parse(JSON.parse(json));
const box = new T.Box3().setFromObject(imported);
assert(Math.abs(box.min.y) < 1e-6 && Math.abs(box.max.y - 0.729) < 1e-6);
assert(
  Math.abs(box.max.x - 0.114) < 1e-6 && Math.abs(box.max.z - 0.019) < 1e-6,
);
assert.equal(imported.children.length, 5);
for (const item of imported.children) {
  assert.equal(
    item.material.color.getHex(),
    item.position.y > 0.71 ? 0xffffff : 0xffda72,
  );
  assert.equal(
    item.geometry.attributes.normal.count,
    item.geometry.attributes.uv.count,
  );
  assert.equal(
    item.geometry.attributes.position.count,
    item.geometry.attributes.normal.count,
  );
}
writeFileSync("games/spl-t20-cricket/src/wicket.json", json);
