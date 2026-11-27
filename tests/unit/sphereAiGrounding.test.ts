import { selectRelevantChunks } from '../../functions/src/sphereAi';

const chunks = [
  {
    materialId: 'm1',
    materialTitle: 'Week 1 – Intro to SDLC',
    page: 1,
    text: 'Software Engineering covers requirements engineering, design, and testing.',
  },
  {
    materialId: 'm1',
    materialTitle: 'Week 1 – Intro to SDLC',
    page: 2,
    text: 'Waterfall model progresses sequentially from specification to maintenance.',
  },
  {
    materialId: 'm2',
    materialTitle: 'Week 5 – Testing',
    page: 3,
    text: 'Unit testing verifies individual functions while integration testing checks module boundaries.',
  },
  {
    materialId: 'm2',
    materialTitle: 'Week 5 – Testing',
    page: 4,
    text: 'Black-box testing uses equivalence partitioning and boundary value analysis.',
  },
];

describe('Sphere AI chunk grounding selector', () => {
  test('ranks matching course excerpts first for Q&A', () => {
    const selected = selectRelevantChunks(
      chunks,
      'qa',
      'What is equivalence partitioning in black-box testing?',
      2
    );
    expect(selected).toHaveLength(2);
    expect(selected[0].page).toBe(4);
    expect(selected[0].materialTitle).toBe('Week 5 – Testing');
  });

  test('samples across course materials evenly for summaries and quizzes', () => {
    const selected = selectRelevantChunks(chunks, 'quiz', '', 2);
    expect(selected).toHaveLength(2);
    expect(selected[0].page).toBe(1);
    expect(selected[1].page).toBe(3);
  });
});
