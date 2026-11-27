import React, { useCallback, useEffect, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Button } from '@/components/ui/Button';
import { SegmentedControl, SegmentOption } from '@/components/ui/SegmentedControl';
import { SelectField } from '@/components/ui/SelectField';
import { TopPageHeader } from '@/components/ui/TopPageHeader';
import {
  AiCitation,
  querySphereAi,
  SphereAiMode,
  SphereQuizQuestion,
} from '@/services/aiService';
import {
  fetchCourseMaterials,
  fetchCourses,
} from '@/services/repositoryService';
import { colors, radii, spacing, touchTarget } from '@/theme/tokens';
import { fontFamilies, typography } from '@/theme/typography';
import { Course, Material } from '@/types/models';

const MODE_OPTIONS: SegmentOption<SphereAiMode>[] = [
  { value: 'qa', label: 'Q&A' },
  { value: 'summary', label: 'Summary' },
  { value: 'quiz', label: 'Quiz (5)' },
];

interface ChatTurn {
  id: string;
  question: string;
  answer: string;
  citations: AiCitation[];
}

export default function SphereAiScreen() {
  const params = useLocalSearchParams<{
    courseId?: string;
    materialId?: string;
  }>();

  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState(params.courseId ?? '');
  const [materials, setMaterials] = useState<Material[]>([]);
  const [selectedMaterialId, setSelectedMaterialId] = useState(
    params.materialId ?? ''
  );

  const [mode, setMode] = useState<SphereAiMode>('qa');
  const [promptInput, setPromptInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [chatHistory, setChatHistory] = useState<ChatTurn[]>([]);
  const [summaryResult, setSummaryResult] = useState<{
    text: string;
    citations: AiCitation[];
  } | null>(null);
  const [quizQuestions, setQuizQuestions] = useState<SphereQuizQuestion[]>([]);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  useEffect(() => {
    fetchCourses().then((list) => {
      setCourses(list);
      if (params.courseId) {
        setSelectedCourseId(params.courseId);
      } else if (!selectedCourseId && list.length > 0) {
        setSelectedCourseId(list[0].id);
      }
    });
  }, [params.courseId]);

  useEffect(() => {
    if (!selectedCourseId) {
      setMaterials([]);
      return;
    }
    fetchCourseMaterials(selectedCourseId, false).then((mats) => {
      setMaterials(mats);
      if (params.materialId && mats.some((m) => m.id === params.materialId)) {
        setSelectedMaterialId(params.materialId);
      } else {
        setSelectedMaterialId('');
      }
    });
  }, [selectedCourseId, params.materialId]);

  const handleAsk = useCallback(async () => {
    if (!selectedCourseId) {
      setError('Select a course first.');
      return;
    }
    if (mode === 'qa' && !promptInput.trim()) {
      setError('Enter a question grounded in your course materials.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const res = await querySphereAi({
        courseId: selectedCourseId,
        materialId: selectedMaterialId || undefined,
        mode,
        prompt: mode === 'qa' ? promptInput.trim() : undefined,
        questionCount: 5,
      });

      if (mode === 'qa') {
        setChatHistory((prev) => [
          ...prev,
          {
            id: String(Date.now()),
            question: promptInput.trim(),
            answer: res.answer,
            citations: res.citations,
          },
        ]);
        setPromptInput('');
      } else if (mode === 'summary') {
        setSummaryResult({
          text: res.answer,
          citations: res.citations,
        });
      } else {
        setQuizQuestions(res.questions ?? []);
        setSelectedAnswers({});
        setQuizSubmitted(false);
        if (!res.questions?.length) {
          setError(res.answer);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Sphere AI could not respond right now.'
      );
    } finally {
      setLoading(false);
    }
  }, [selectedCourseId, selectedMaterialId, mode, promptInput]);

  const score = quizQuestions.reduce((acc, q, idx) => {
    return acc + (selectedAnswers[idx] === q.correctIndex ? 1 : 0);
  }, 0);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top']}>
      <TopPageHeader eyebrow="CURRICULUM-GROUNDED" title="Sphere AI" />

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <SelectField
            label="Course"
            placeholder="Select course"
            options={courses.map((c) => ({
              value: c.id,
              label: `${c.code} · ${c.title}`,
            }))}
            value={selectedCourseId}
            onChange={(id) => {
              setSelectedCourseId(id);
              setSelectedMaterialId('');
              setChatHistory([]);
              setSummaryResult(null);
              setQuizQuestions([]);
            }}
          />

          <SelectField
            label="Material scope (optional)"
            placeholder="All published materials in course"
            options={[
              { value: '', label: 'All published materials in course' },
              ...materials.map((m) => ({ value: m.id, label: m.title })),
            ]}
            value={selectedMaterialId}
            onChange={setSelectedMaterialId}
            disabled={!selectedCourseId}
          />

          <View style={styles.segmentWrap}>
            <SegmentedControl
              options={MODE_OPTIONS}
              value={mode}
              onChange={(next) => {
                setMode(next);
                setError('');
              }}
            />
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}

          {mode === 'qa' ? (
            <View>
              {chatHistory.length === 0 ? (
                <View style={styles.infoBox}>
                  <Text style={typography.caption}>
                    Ask any study question. Sphere AI answers strictly from the selected
                    course materials and cites the exact file and page number.
                  </Text>
                </View>
              ) : (
                chatHistory.map((turn) => (
                  <View key={turn.id} style={styles.turnCard}>
                    <Text style={styles.questionText}>Q: {turn.question}</Text>
                    <Text style={styles.answerText}>{turn.answer}</Text>
                    {turn.citations.length > 0 ? (
                      <View style={styles.citationRow}>
                        {turn.citations.map((c, idx) => (
                          <View key={idx} style={styles.citationPill}>
                            <Text style={styles.citationText}>
                              {c.materialTitle} · Page {c.page}
                            </Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </View>
                ))
              )}

              <View style={styles.qaComposer}>
                <TextInput
                  value={promptInput}
                  onChangeText={setPromptInput}
                  placeholder="Ask about a concept from this course..."
                  placeholderTextColor={colors.muted}
                  multiline
                  style={styles.qaInput}
                />
                <Button
                  title="Ask Sphere AI"
                  onPress={handleAsk}
                  loading={loading}
                  disabled={!selectedCourseId || !promptInput.trim()}
                  variant="navy"
                />
              </View>
            </View>
          ) : null}

          {mode === 'summary' ? (
            <View>
              <Button
                title="Generate material summary"
                onPress={handleAsk}
                loading={loading}
                disabled={!selectedCourseId}
                variant="navy"
                style={styles.modeBtn}
              />

              {summaryResult ? (
                <View style={styles.turnCard}>
                  <Text style={styles.answerText}>{summaryResult.text}</Text>
                  {summaryResult.citations.length > 0 ? (
                    <View style={styles.citationRow}>
                      {summaryResult.citations.map((c, idx) => (
                        <View key={idx} style={styles.citationPill}>
                          <Text style={styles.citationText}>
                            {c.materialTitle} · Page {c.page}
                          </Text>
                        </View>
                      ))}
                    </View>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}

          {mode === 'quiz' ? (
            <View>
              <Button
                title={
                  quizQuestions.length > 0
                    ? 'Generate new 5-question quiz'
                    : 'Start 5-question practice quiz'
                }
                onPress={handleAsk}
                loading={loading}
                disabled={!selectedCourseId}
                variant="gold"
                style={styles.modeBtn}
              />

              {quizQuestions.length > 0 ? (
                <>
                  {quizSubmitted ? (
                    <View style={styles.scoreCard}>
                      <Text style={styles.scoreTitle}>
                        Score: {score} / {quizQuestions.length}
                      </Text>
                      <Text style={styles.scoreSub}>
                        Review the explanations and page citations below.
                      </Text>
                    </View>
                  ) : null}

                  {quizQuestions.map((q, qIndex) => {
                    const chosen = selectedAnswers[qIndex];
                    return (
                      <View key={qIndex} style={styles.quizCard}>
                        <Text style={styles.quizQuestion}>
                          {qIndex + 1}. {q.question}
                        </Text>

                        {q.options.map((opt, oIndex) => {
                          const isSelected = chosen === oIndex;
                          const isCorrect = q.correctIndex === oIndex;
                          return (
                            <Pressable
                              key={oIndex}
                              disabled={quizSubmitted}
                              onPress={() =>
                                setSelectedAnswers((prev) => ({
                                  ...prev,
                                  [qIndex]: oIndex,
                                }))
                              }
                              style={[
                                styles.optionRow,
                                isSelected && styles.optionSelected,
                                quizSubmitted && isCorrect && styles.optionCorrect,
                                quizSubmitted &&
                                  isSelected &&
                                  !isCorrect &&
                                  styles.optionWrong,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.optionText,
                                  isSelected && !quizSubmitted && styles.optionTextSelected,
                                ]}
                              >
                                {String.fromCharCode(65 + oIndex)}. {opt}
                              </Text>
                            </Pressable>
                          );
                        })}

                        {quizSubmitted ? (
                          <View style={styles.explanationBox}>
                            <Text style={styles.explanationText}>
                              {q.explanation}
                            </Text>
                            {q.citation ? (
                              <Text style={styles.citationInline}>
                                Source: {q.citation.materialTitle} · Page{' '}
                                {q.citation.page}
                              </Text>
                            ) : null}
                          </View>
                        ) : null}
                      </View>
                    );
                  })}

                  {!quizSubmitted ? (
                    <Button
                      title="Check answers"
                      onPress={() => setQuizSubmitted(true)}
                      disabled={
                        Object.keys(selectedAnswers).length < quizQuestions.length
                      }
                      variant="navy"
                    />
                  ) : null}
                </>
              ) : null}
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.white },
  flex: { flex: 1 },
  content: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxxl },
  segmentWrap: {
    marginBottom: spacing.lg,
  },
  errorBox: {
    backgroundColor: colors.errorBg,
    borderWidth: 1,
    borderColor: colors.error,
    borderRadius: radii.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  errorText: {
    ...typography.caption,
    color: colors.error,
  },
  infoBox: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  turnCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.line,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  questionText: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 14,
    color: colors.navy,
    marginBottom: spacing.sm,
  },
  answerText: {
    ...typography.body,
    fontSize: 14,
    lineHeight: 21,
  },
  citationRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.md,
  },
  citationPill: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  citationText: {
    fontFamily: fontFamilies.medium,
    fontSize: 11,
    color: colors.navy,
  },
  qaComposer: {
    marginTop: spacing.sm,
    gap: spacing.md,
  },
  qaInput: {
    minHeight: 72,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.button,
    padding: spacing.md,
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    color: colors.ink,
    textAlignVertical: 'top',
  },
  modeBtn: {
    marginBottom: spacing.lg,
  },
  scoreCard: {
    backgroundColor: colors.navy,
    borderRadius: radii.card,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  scoreTitle: {
    fontFamily: fontFamilies.bold,
    fontSize: 20,
    color: colors.white,
  },
  scoreSub: {
    fontFamily: fontFamilies.regular,
    fontSize: 12,
    color: colors.surface,
    marginTop: 4,
  },
  quizCard: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.card,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  quizQuestion: {
    fontFamily: fontFamilies.semiBold,
    fontSize: 15,
    color: colors.ink,
    marginBottom: spacing.md,
  },
  optionRow: {
    minHeight: touchTarget.minHeight,
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    marginBottom: spacing.sm,
  },
  optionSelected: {
    backgroundColor: colors.navy,
    borderColor: colors.navy,
  },
  optionCorrect: {
    backgroundColor: colors.successBg,
    borderColor: colors.success,
  },
  optionWrong: {
    backgroundColor: colors.errorBg,
    borderColor: colors.error,
  },
  optionText: {
    fontFamily: fontFamilies.regular,
    fontSize: 14,
    color: colors.ink,
  },
  optionTextSelected: {
    color: colors.white,
    fontFamily: fontFamilies.medium,
  },
  explanationBox: {
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  explanationText: {
    ...typography.caption,
    color: colors.ink,
  },
  citationInline: {
    ...typography.small,
    color: colors.navy,
    marginTop: 4,
  },
});
