import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CircuitFormatError,
  GATES,
  GATE_MAP,
  SAMPLE_CIRCUITS,
  applyMatrixToState,
  blochCoordinates,
  densityBlochCoordinates,
  expandedMatrix,
  formatComplex,
  formatDegrees,
  identity,
  magnitudeSquared,
  multiplyMatrices,
  parseDegrees,
  parseShots,
  qubitsChangedAfterMeasurement,
  readCircuit,
  sampleCounts,
  simulateCircuit,
  toQasm,
  type Complex,
  type Matrix,
  type PlacedGate,
} from './quantum.ts';

const EPSILON = 1e-9;
const complex = (re: number, im = 0): Complex => ({ re, im });

function assertClose(actual: number, expected: number, message?: string) {
  assert.ok(
    Math.abs(actual - expected) <= EPSILON,
    message ?? `Expected ${actual} to be within ${EPSILON} of ${expected}`
  );
}

function assertComplexClose(actual: Complex, expected: Complex, message?: string) {
  assertClose(actual.re, expected.re, `${message ?? 'Complex value'} real component`);
  assertClose(actual.im, expected.im, `${message ?? 'Complex value'} imaginary component`);
}

function assertMatrixClose(actual: Matrix, expected: Matrix, message?: string) {
  assert.equal(actual.length, expected.length, `${message ?? 'Matrix'} row count`);
  actual.forEach((row, rowIndex) => {
    assert.equal(row.length, expected[rowIndex].length, `${message ?? 'Matrix'} column count`);
    row.forEach((value, columnIndex) => {
      assertComplexClose(value, expected[rowIndex][columnIndex], `${message ?? 'Matrix'} [${rowIndex}, ${columnIndex}]`);
    });
  });
}

function conjugateTranspose(matrix: Matrix): Matrix {
  return matrix[0].map((_, column) =>
    matrix.map((row) => ({ re: row[column].re, im: -row[column].im }))
  );
}

function assertUnitary(matrix: Matrix, message?: string) {
  assertMatrixClose(
    multiplyMatrices(conjugateTranspose(matrix), matrix),
    identity(matrix.length),
    message
  );
}

function gate(id: string) {
  const definition = GATE_MAP.get(id);
  assert.ok(definition, `Gate ${id} exists`);
  return definition;
}

function placed(
  gateId: string,
  column: number,
  targets: number[],
  parameter?: number
): PlacedGate {
  return { id: `${gateId}-${column}-${targets.join('-')}`, gateId, column, targets, parameter };
}

function matrixForSequence(gates: PlacedGate[], qubits = 2) {
  return simulateCircuit(gates, qubits).finalMatrix;
}

test('all 28 gate definitions have valid dimensions and unitary matrices', () => {
  assert.equal(GATES.length, 28);
  GATES.forEach((definition) => {
    const kind = definition.kind ?? 'unitary';
    const matrix = definition.matrix(definition.defaultParameter);
    if (kind !== 'unitary') {
      assert.deepEqual(matrix, [], `${definition.id} is a marker rather than a unitary`);
      return;
    }
    const size = 2 ** definition.arity;
    assert.equal(matrix.length, size, `${definition.id} row count`);
    matrix.forEach((row) => {
      assert.equal(row.length, size, `${definition.id} column count`);
      row.forEach((value) => {
        assert.ok(Number.isFinite(value.re) && Number.isFinite(value.im), `${definition.id} contains finite values`);
      });
    });
    assertUnitary(matrix, `${definition.id} is unitary`);
  });
});

test('parameterized gates remain unitary and invert at the negative angle', () => {
  const angles = [-Math.PI, -0.731, 0, 0.418, Math.PI];
  GATES.filter((definition) => definition.parameter).forEach((definition) => {
    angles.forEach((angle) => {
      const forward = definition.matrix(angle);
      const inverse = definition.matrix(-angle);
      assertUnitary(forward, `${definition.id}(${angle}) is unitary`);
      assertMatrixClose(
        multiplyMatrices(inverse, forward),
        identity(forward.length),
        `${definition.id}(${angle}) inverse`
      );
    });
  });
});

test('fixed inverse pairs and self-inverse gates compose to identity', () => {
  ['h', 'x', 'y', 'z', 'id', 'swap', 'cx', 'cz'].forEach((id) => {
    const matrix = gate(id).matrix();
    assertMatrixClose(multiplyMatrices(matrix, matrix), identity(matrix.length), `${id} squared`);
  });
  [['s', 'sdg'], ['t', 'tdg'], ['sx', 'sxdg']].forEach(([forwardId, inverseId]) => {
    const forward = gate(forwardId).matrix();
    const inverse = gate(inverseId).matrix();
    assertMatrixClose(multiplyMatrices(inverse, forward), identity(forward.length), `${forwardId}/${inverseId}`);
  });
});

test('qubit ordering uses q[0] as the most-significant basis bit', () => {
  const initial = [complex(1), complex(0), complex(0), complex(0)];
  const x = gate('x').matrix();
  assert.deepEqual(applyMatrixToState(initial, x, [0], 2), [complex(0), complex(0), complex(1), complex(0)]);
  assert.deepEqual(applyMatrixToState(initial, x, [1], 2), [complex(0), complex(1), complex(0), complex(0)]);

  const q0Control = simulateCircuit([
    placed('x', 0, [0]),
    placed('cx', 1, [0, 1]),
  ], 2).state;
  assert.deepEqual(q0Control, [complex(0), complex(0), complex(0), complex(1)]);

  const q1Control = simulateCircuit([
    placed('x', 0, [1]),
    placed('cx', 1, [1, 0]),
  ], 2).state;
  assert.deepEqual(q1Control, [complex(0), complex(0), complex(0), complex(1)]);
});

test('expanded matrices act identically to direct local application', () => {
  const input = [complex(0.5), complex(0, 0.5), complex(-0.5), complex(0, -0.5)];
  GATES.filter((definition) => (definition.kind ?? 'unitary') === 'unitary').forEach((definition) => {
    const targets = definition.arity === 1 ? [1] : [1, 0];
    const local = definition.matrix(definition.defaultParameter);
    const direct = applyMatrixToState(input, local, targets, 2);
    const system = applyMatrixToState(input, expandedMatrix(local, targets, 2), [0, 1], 2);
    direct.forEach((value, index) => assertComplexClose(value, system[index], `${definition.id} expanded state ${index}`));
  });
});

test('Bell and GHZ samples produce the expected entangled states', () => {
  const bell = simulateCircuit(
    SAMPLE_CIRCUITS.bell.gates.map((item, index) => ({ ...item, id: `bell-${index}` })),
    SAMPLE_CIRCUITS.bell.qubits
  ).state;
  const half = 1 / Math.sqrt(2);
  [complex(half), complex(0), complex(0), complex(half)].forEach((value, index) => {
    assertComplexClose(bell[index], value, `Bell amplitude ${index}`);
  });

  const ghz = simulateCircuit(
    SAMPLE_CIRCUITS.ghz.gates.map((item, index) => ({ ...item, id: `ghz-${index}` })),
    SAMPLE_CIRCUITS.ghz.qubits
  ).state;
  ghz.forEach((value, index) => {
    assertComplexClose(value, index === 0 || index === 7 ? complex(half) : complex(0), `GHZ amplitude ${index}`);
  });
});

test('every sample stays normalized and its final matrix reproduces its state', () => {
  Object.entries(SAMPLE_CIRCUITS).forEach(([sampleId, sample]) => {
    const gates = sample.gates.map((item, index) => ({ ...item, id: `${sampleId}-${index}` }));
    const simulation = simulateCircuit(gates, sample.qubits);
    const probability = simulation.state.reduce((total, value) => total + magnitudeSquared(value), 0);
    assertClose(probability, 1, `${sampleId} probability`);
    assertUnitary(simulation.finalMatrix, `${sampleId} final matrix`);

    const initial = Array.from({ length: 2 ** sample.qubits }, (_, index) => index ? complex(0) : complex(1));
    const matrixState = applyMatrixToState(initial, simulation.finalMatrix, Array.from({ length: sample.qubits }, (_, index) => index), sample.qubits);
    simulation.state.forEach((value, index) => assertComplexClose(value, matrixState[index], `${sampleId} final state ${index}`));
  });
});

test('Bloch coordinates identify each qubit correctly', () => {
  assert.deepEqual(blochCoordinates([complex(1), complex(0), complex(0), complex(0)], 0), { x: 0, y: 0, z: 1, length: 1 });
  assert.deepEqual(blochCoordinates([complex(0), complex(0), complex(1), complex(0)], 0), { x: 0, y: 0, z: -1, length: 1 });
  assert.deepEqual(blochCoordinates([complex(0), complex(1), complex(0), complex(0)], 0), { x: 0, y: 0, z: 1, length: 1 });
  assert.deepEqual(blochCoordinates([complex(0), complex(1), complex(0), complex(0)], 1), { x: 0, y: 0, z: -1, length: 1 });

  const half = 1 / Math.sqrt(2);
  const plusOnQ0 = [complex(half), complex(0), complex(half), complex(0)];
  const plusCoordinates = blochCoordinates(plusOnQ0, 0);
  assertClose(plusCoordinates.x, 1);
  assertClose(plusCoordinates.y, 0);
  assertClose(plusCoordinates.z, 0);

  const plusIOnQ0 = [complex(half), complex(0), complex(0, half), complex(0)];
  assertClose(blochCoordinates(plusIOnQ0, 0).y, 1);

  const bell = [complex(half), complex(0), complex(0), complex(half)];
  assertClose(blochCoordinates(bell, 0).length, 0);
  assertClose(blochCoordinates(bell, 1).length, 0);
});

test('custom OpenQASM gate decompositions match the simulator matrices', () => {
  const angle = 0.713;
  const iswap = matrixForSequence([
    placed('s', 0, [0]), placed('s', 0, [1]),
    placed('swap', 1, [0, 1]), placed('cz', 2, [0, 1]),
  ]);
  assertMatrixClose(iswap, gate('iswap').matrix(), 'iSwap decomposition');

  const rzz = matrixForSequence([
    placed('cx', 0, [0, 1]), placed('rz', 1, [1], angle), placed('cx', 2, [0, 1]),
  ]);
  assertMatrixClose(rzz, gate('rzz').matrix(angle), 'Rzz decomposition');

  const rxx = matrixForSequence([
    placed('h', 0, [0]), placed('h', 0, [1]), placed('cx', 1, [0, 1]),
    placed('rz', 2, [1], angle), placed('cx', 3, [0, 1]),
    placed('h', 4, [0]), placed('h', 4, [1]),
  ]);
  assertMatrixClose(rxx, gate('rxx').matrix(angle), 'Rxx decomposition');

  const ryy = matrixForSequence([
    placed('rx', 0, [0], Math.PI / 2), placed('rx', 0, [1], Math.PI / 2),
    placed('cx', 1, [0, 1]), placed('rz', 2, [1], angle), placed('cx', 3, [0, 1]),
    placed('rx', 4, [0], -Math.PI / 2), placed('rx', 4, [1], -Math.PI / 2),
  ]);
  assertMatrixClose(ryy, gate('ryy').matrix(angle), 'Ryy decomposition');
});

test('OpenQASM output is ordered, complete, and defines non-standard gates', () => {
  const gates = [
    placed('h', 0, [0]), placed('cx', 1, [0, 1]), placed('sxdg', 2, [0]),
    placed('iswap', 3, [0, 1]), placed('rxx', 4, [0, 1], 0.25),
    placed('ryy', 5, [0, 1], -0.5), placed('rzz', 6, [0, 1], 0.75),
    placed('barrier', 7, [0]), placed('measure', 8, [0]),
  ];
  const qasm = toQasm(gates, 2);
  assert.match(qasm, /^OPENQASM 3\.0;\ninclude "stdgates\.inc";/);
  ['gate sxdg', 'gate iswap', 'gate rxx', 'gate ryy', 'gate rzz'].forEach((definition) => assert.match(qasm, new RegExp(definition)));
  assert.match(qasm, /rxx\(0\.250000\) q\[0\], q\[1\];/);
  assert.match(qasm, /ryy\(-0\.500000\) q\[0\], q\[1\];/);
  assert.match(qasm, /barrier q\[0\];/);
  assert.match(qasm, /c\[0\] = measure q\[0\];/);
  assert.ok(qasm.indexOf('h q[0];') < qasm.indexOf('cx q[0], q[1];'), 'instructions follow column order');

  const standardOnly = toQasm([placed('h', 0, [0]), placed('cx', 1, [0, 1])], 2);
  assert.doesNotMatch(standardOnly, /gate (sxdg|iswap|rxx|ryy|rzz)/);
});

test('angles accept negatives and decimals and survive a round trip', () => {
  assertClose(parseDegrees('-45')!, -Math.PI / 4);
  assertClose(parseDegrees('22.5')!, Math.PI / 8);
  assertClose(parseDegrees('-0.25')!, -Math.PI / 720);
  assert.equal(parseDegrees('0'), 0);
  ['', ' ', '-', '.', 'abc', '1e999', 'Infinity', 'NaN'].forEach((text) => {
    assert.equal(parseDegrees(text), null, `"${text}" is not an angle yet`);
  });
  ['-45', '22.5', '0', '60', '-0.25', '33.333333', '360', '720.125'].forEach((text) => {
    assert.equal(formatDegrees(parseDegrees(text)!), text);
  });
  assert.equal(formatDegrees(Math.PI / 3), '60');
});

test('measured qubits are flagged only when a later gate can flip them', () => {
  const measure = placed('measure', 1, [0]);
  const flagged = (...after: PlacedGate[]) => qubitsChangedAfterMeasurement([placed('h', 0, [0]), measure, ...after]);

  assert.deepEqual(flagged(placed('h', 2, [0])), [0], 'H, M, H');
  assert.deepEqual(flagged(placed('cx', 2, [1, 0])), [0], 'measured qubit is the CX target');
  assert.deepEqual(flagged(placed('swap', 2, [0, 1])), [0], 'swap moves the measured qubit');
  assert.deepEqual(flagged(placed('rx', 2, [0], 0.3)), [0], 'rotation');

  assert.deepEqual(flagged(), [], 'measurement last');
  assert.deepEqual(flagged(placed('h', 2, [1])), [], 'gate on another qubit');
  assert.deepEqual(flagged(placed('cx', 2, [0, 1])), [], 'measured qubit is the control');
  assert.deepEqual(flagged(placed('rz', 2, [0], 0.3)), [], 'phase only');
  assert.deepEqual(flagged(placed('rx', 2, [0], 0)), [], 'zero rotation');
  assert.deepEqual(flagged(placed('barrier', 2, [0]), placed('measure', 3, [0])), [], 'markers');
  assert.deepEqual(flagged(placed('h', 2, [0]), placed('measure', 3, [0])), [], 'measured again after the gate');

  const listedOutOfOrder = [placed('h', 2, [0]), measure, placed('h', 0, [0])];
  assert.deepEqual(qubitsChangedAfterMeasurement(listedOutOfOrder), [0], 'uses time order, not list order');
  const both = [placed('measure', 0, [1]), placed('measure', 0, [0]), placed('x', 1, [1]), placed('x', 1, [0])];
  assert.deepEqual(qubitsChangedAfterMeasurement(both), [0, 1]);
});

type Branch = { state: Complex[]; recorded: Map<number, boolean> };

/** An independent simulator: follows every possible measurement result as its own (unnormalised) state. */
function branchesOf(gates: PlacedGate[], qubits: number) {
  let branches: Branch[] = [{
    state: Array.from({ length: 2 ** qubits }, (_, index) => complex(index ? 0 : 1)), recorded: new Map(),
  }];
  [...gates].sort((a, b) => a.column - b.column).forEach((item) => {
    if (item.gateId === 'measure') {
      const [qubit] = item.targets;
      const mask = 1 << (qubits - 1 - qubit);
      branches = branches.flatMap(({ state, recorded }) => [false, true].map((one) => ({
        state: state.map((value, index) => (((index & mask) !== 0) === one ? value : complex(0))),
        recorded: new Map(recorded).set(qubit, one),
      })));
    } else {
      const matrix = gate(item.gateId).matrix(item.parameter);
      branches = branches.map(({ state, recorded }) => ({ state: applyMatrixToState(state, matrix, item.targets, qubits), recorded }));
    }
  });
  return branches;
}

const branchProbabilities = (branches: Branch[]) => branches[0].state.map((_, index) =>
  branches.reduce((total, { state }) => total + magnitudeSquared(state[index]), 0));

test('a measurement in the middle of a circuit collapses its qubit', () => {
  const half = 1 / Math.sqrt(2);
  const hmh = simulateCircuit([placed('h', 0, [0]), placed('measure', 1, [0]), placed('h', 2, [0])], 2);
  [0.5, 0, 0.5, 0].forEach((value, index) => assertClose(hmh.probabilities[index], value, `H, M, H outcome ${index}`));
  assert.deepEqual(hmh.midCircuitQubits, [0]);
  assert.ok(hmh.density);
  assertClose(densityBlochCoordinates(hmh.density, 0).length, 0);
  assertClose(densityBlochCoordinates(hmh.density, 1).z, 1);
  assert.deepEqual(hmh.steps.map((step) => step.afterMidCircuitMeasurement), [false, true, true]);

  const readout = simulateCircuit([placed('h', 0, [0]), placed('measure', 1, [0])], 2);
  assert.equal(readout.density, null, 'a final measurement keeps the amplitudes on show');
  assert.deepEqual(readout.midCircuitQubits, []);
  assertComplexClose(readout.state[2], complex(half));

  const definite = simulateCircuit([placed('x', 0, [0]), placed('measure', 1, [0]), placed('h', 2, [0])], 2);
  assert.equal(definite.density, null, 'measuring a definite |1⟩ changes nothing');
  assertComplexClose(definite.state[2], complex(-half));
});

test('random circuits match a simulator that follows every measurement result', () => {
  let seed = 7;
  const random = (limit: number) => {
    seed = (seed * 48271) % 2147483647;
    return seed % limit;
  };
  const unitary = GATES.filter((definition) => (definition.kind ?? 'unitary') === 'unitary');
  let mixed = 0;
  let sameAsRecorded = 0;
  for (let circuit = 0; circuit < 1000; circuit += 1) {
    const gates = Array.from({ length: 7 }, (_, column) => {
      if (random(4) === 0) return placed('measure', column, [random(3)]);
      const definition = unitary[random(unitary.length)];
      const first = random(3);
      const targets = definition.arity === 1 ? [first] : [first, (first + 1 + random(2)) % 3];
      return placed(definition.id, column, targets, definition.parameter ? random(628) / 100 : undefined);
    });
    const branches = branchesOf(gates, 3);
    const actual = simulateCircuit(gates, 3);
    branchProbabilities(branches).forEach((value, index) =>
      assertClose(actual.probabilities[index], value, `circuit ${circuit}, outcome ${index}`));

    if (actual.density) {
      mixed += 1;
      // Final readouts are left out of the displayed state, so leave them out here too.
      const lastGate = (qubit: number) => Math.max(-1, ...gates
        .filter((item) => item.gateId !== 'measure' && item.targets.includes(qubit)).map((item) => item.column));
      const shown = branchesOf(gates.filter((item) => item.gateId !== 'measure' || lastGate(item.targets[0]) > item.column), 3);
      [0, 1, 2].forEach((qubit) => {
        const point = densityBlochCoordinates(actual.density!, qubit);
        (['x', 'y', 'z'] as const).forEach((axis) => assertClose(
          point[axis],
          shown.reduce((total, { state }) => total + blochCoordinates(state, qubit)[axis], 0),
          `circuit ${circuit}, q[${qubit}] ${axis}`
        ));
      });
    }

    const changed = qubitsChangedAfterMeasurement(gates);
    branches.forEach(({ state, recorded }) => recorded.forEach((one, qubit) => {
      if (changed.includes(qubit)) return;
      sameAsRecorded += 1;
      state.forEach((value, index) => {
        if (((index & (4 >> qubit)) !== 0) !== one) assertClose(magnitudeSquared(value), 0, `circuit ${circuit}, q[${qubit}] keeps its recorded value`);
      });
    }));
  }
  assert.ok(mixed > 100 && sameAsRecorded > 100, `both cases are covered (${mixed} / ${sameAsRecorded})`);
});

test('sampling follows the probabilities and never reports an impossible outcome', () => {
  const sequence = (...values: number[]) => () => values.shift()!;
  assert.deepEqual(sampleCounts([0, 0.5, 0.5, 0], 4, sequence(0, 0.49, 0.5, 1 - 1e-16)), { '01': 2, '10': 2 });
  assert.deepEqual(sampleCounts([1 - 1e-15, 0, 0, 0], 1, () => 1), { '00': 1 }, 'rounding never spills into |11⟩');

  const counts = sampleCounts([0.25, 0, 0, 0.75], 20000);
  assert.deepEqual(Object.keys(counts).sort(), ['00', '11']);
  assert.equal(counts['00'] + counts['11'], 20000);
  assert.ok(Math.abs(counts['00'] / 20000 - 0.25) < 0.03);
});

test('shots are whole numbers within the limit', () => {
  assert.deepEqual(['1', '500', '10.9', '100000', '999999'].map(parseShots), [1, 500, 10, 100000, 100000]);
  ['', ' ', '0', '-5', '0.5', 'abc', '1e999'].forEach((text) => assert.equal(parseShots(text), null, `"${text}"`));
});

test('amplitudes that round to zero are shown as zero', () => {
  assert.equal(formatComplex(complex(1, -0.0002)), '1');
  assert.equal(formatComplex(complex(0, -0.0004)), '0');
  assert.equal(formatComplex(complex(0, -0.0006)), '-0.001i');
  assert.equal(formatComplex(complex(0.5, 0.5)), '0.500+0.500i');
});

const saved = (...gates: unknown[]) => ({ name: 'Test', qubits: 2, columns: 8, gates });
const savedGate = (gateId: string, extra: object = {}) => ({ id: 'a', gateId, column: 0, targets: [0], ...extra });

test('import rejects a missing, stray or non-numeric angle and says which gate', () => {
  [undefined, null, '1.5', 'abc', Number.NaN, Number.POSITIVE_INFINITY, {}].forEach((parameter) => {
    assert.throws(
      () => readCircuit(saved(savedGate('rx', { parameter }))),
      (error) => error instanceof CircuitFormatError && error.message === 'Rotate X in time slice 1 needs a numeric angle',
      `rx with ${String(parameter)}`
    );
  });
  assert.throws(() => readCircuit(saved(savedGate('rx'))), /needs a numeric angle/);
  [1.5, 0, null, 'abc'].forEach((parameter) => {
    ['h', 'measure', 'barrier'].forEach((gateId) => {
      assert.throws(
        () => readCircuit(saved(savedGate(gateId, { parameter }))),
        (error) => error instanceof CircuitFormatError && error.message.endsWith('in time slice 1 does not take an angle'),
        `${gateId} with ${String(parameter)}`
      );
    });
  });
});

test('import still rejects malformed circuits', () => {
  const bad = [
    null, 'text', {}, { ...saved(), qubits: 1 }, { ...saved(), columns: 99 }, saved(null), saved(savedGate('nope')),
    saved(savedGate('h', { targets: [2] })), saved(savedGate('cx')), saved(savedGate('h', { column: 8 })),
    saved(savedGate('h'), savedGate('x', { id: 'b' })),
  ];
  bad.forEach((value, index) => assert.throws(() => readCircuit(value), CircuitFormatError, `case ${index}`));
});

test('import gives every gate its own id', () => {
  const circuit = readCircuit(saved(savedGate('x'), savedGate('h', { targets: [1], extra: true })));
  assert.deepEqual(circuit.gates, [
    { id: 'saved-0', gateId: 'x', column: 0, targets: [0] },
    { id: 'saved-1', gateId: 'h', column: 0, targets: [1] },
  ]);
});

test('every gate the playground can place survives save and import as valid OpenQASM', () => {
  GATES.forEach((definition) => {
    const targets = definition.arity === 1 ? [0] : [0, 1];
    const original = saved(placed(definition.id, 0, targets, definition.defaultParameter));
    const circuit = readCircuit(JSON.parse(JSON.stringify(original)));
    const line = toQasm(circuit.gates, circuit.qubits).split('\n').pop()!;
    if (definition.parameter) assert.match(line, /^\w+\(-?\d+\.\d{6}\) q\[0\]/, definition.id);
    else assert.doesNotMatch(line, /\(/, definition.id);
  });
  Object.values(SAMPLE_CIRCUITS).forEach((sample) => {
    const gates = sample.gates.map((item, index) => ({ ...item, id: String(index) }));
    assert.equal(readCircuit({ name: ' ', qubits: sample.qubits, columns: 8, gates }).name, 'Untitled circuit');
  });
});
