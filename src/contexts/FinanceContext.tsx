import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  addDoc,
  collection,
  deleteField,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from "firebase/firestore";
import { authorizedUid, db } from "../lib/firebase";
import { useAuth } from "./AuthContext";
import type {
  Account,
  Category,
  FinanceSummary,
  Goal,
  Movement,
  Person,
  Project,
  ProjectContribution,
  RecurringExpense,
  RecurringIncome,
} from "../types";
import { DEFAULT_CATEGORIES } from "../types";
import { canDeleteLoanMovement, loanBalance } from "../lib/thirdParties";

interface FinanceValue {
  accounts: Account[];
  movements: Movement[];
  goals: Goal[];
  projects: Project[];
  projectContributions: ProjectContribution[];
  people: Person[];
  categories: Category[];
  recurringIncome: RecurringIncome[];
  recurringExpenses: RecurringExpense[];
  summary: FinanceSummary;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  addAccount: (value: Omit<Account, "id">) => Promise<void>;
  updateAccount: (id: string, value: Omit<Account, "id">) => Promise<void>;
  addMovement: (
    value: Omit<Movement, "id" | "date"> & { date: Date },
  ) => Promise<void>;
  updateMovement: (
    id: string,
    value: { date: Date; description: string },
  ) => Promise<void>;
  addTransfer: (
    sourceAccountId: string,
    destinationAccountId: string,
    amountCents: number,
    date: Date,
    description: string,
  ) => Promise<void>;
  addTransferWithFee: (
    sourceAccountId: string,
    destinationAccountId: string,
    amountCents: number,
    feeCents: number,
    date: Date,
    description: string,
  ) => Promise<void>;
  deleteMovement: (id: string) => Promise<void>;
  addGoal: (value: Omit<Goal, "id">) => Promise<void>;
  updateGoal: (id: string, value: Omit<Goal, "id">) => Promise<void>;
  deleteGoal: (id: string) => Promise<void>;
  addProject: (value: Omit<Project, "id">) => Promise<void>;
  updateProject: (id: string, value: Omit<Project, "id">) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  addProjectContribution: (
    value: Omit<ProjectContribution, "id" | "date"> & { date: Date },
  ) => Promise<void>;
  updateProjectContribution: (
    id: string,
    value: Omit<ProjectContribution, "id">,
  ) => Promise<void>;
  deleteProjectContribution: (id: string) => Promise<void>;
  addPerson: (value: Omit<Person, "id">) => Promise<void>;
  deletePerson: (id: string) => Promise<void>;
  addRecurringIncome: (value: Omit<RecurringIncome, "id">) => Promise<void>;
  updateRecurringIncome: (
    id: string,
    value: Omit<RecurringIncome, "id">,
  ) => Promise<void>;
  deleteRecurringIncome: (id: string) => Promise<void>;
  addRecurringExpense: (value: Omit<RecurringExpense, "id">) => Promise<void>;
  updateRecurringExpense: (
    id: string,
    value: Omit<RecurringExpense, "id">,
  ) => Promise<void>;
  deleteRecurringExpense: (id: string) => Promise<void>;
}
const FinanceContext = createContext<FinanceValue | undefined>(undefined);
const path = (uid: string, name: string) => collection(db, "users", uid, name);

export function FinanceProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [movements, setMovements] = useState<Movement[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectContributions, setProjectContributions] = useState<ProjectContribution[]>([]);
  const [people, setPeople] = useState<Person[]>([]);
  const [categories, setCategories] = useState<Category[]>(DEFAULT_CATEGORIES);
  const [recurringIncome, setRecurringIncome] = useState<RecurringIncome[]>([]);
  const [recurringExpenses, setRecurringExpenses] = useState<
    RecurringExpense[]
  >([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const refresh = async () => {
    if (!user) return;
    setLoading(true);
    setError("");
    try {
      if (authorizedUid && authorizedUid !== user.uid)
        throw new Error("uid-mismatch");
      const [a, m, g, p, c, ri, re, pr, pc] = await Promise.all([
        getDocs(path(user.uid, "accounts")),
        getDocs(query(path(user.uid, "movements"), orderBy("date", "desc"))),
        getDocs(path(user.uid, "goals")),
        getDocs(path(user.uid, "people")),
        getDocs(path(user.uid, "categories")),
        getDocs(path(user.uid, "recurringIncome")),
        getDocs(path(user.uid, "recurringExpenses")),
        getDocs(path(user.uid, "projects")),
        getDocs(path(user.uid, "projectContributions")),
      ]);
      setAccounts(a.docs.map((x) => ({ id: x.id, ...x.data() }) as Account));
      setMovements(m.docs.map((x) => ({ id: x.id, ...x.data() }) as Movement));
      setGoals(g.docs.map((x) => ({ id: x.id, ...x.data() }) as Goal));
      setProjects(pr.docs.map((x) => ({ id: x.id, ...x.data() }) as Project));
      setProjectContributions(
        pc.docs.map((x) => ({ id: x.id, ...x.data() }) as ProjectContribution),
      );
      setPeople(p.docs.map((x) => ({ id: x.id, ...x.data() }) as Person));
      setCategories(
        c.empty
          ? DEFAULT_CATEGORIES
          : c.docs.map((x) => ({ id: x.id, ...x.data() }) as Category),
      );
      setRecurringIncome(
        ri.docs.map((x) => ({ id: x.id, ...x.data() }) as RecurringIncome),
      );
      setRecurringExpenses(
        re.docs.map((x) => ({ id: x.id, ...x.data() }) as RecurringExpense),
      );
    } catch (caught) {
      const code = caught instanceof Error ? caught.message : "";
      setError(
        code === "uid-mismatch"
          ? "El UID de la sesión no coincide con VITE_AUTHORIZED_UID."
          : "Firestore rechazó el acceso. Publica firestore.rules y verifica que su UID coincida con el usuario de Authentication. Esto no se debe a que la base esté vacía.",
      );
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    void refresh();
  }, [user?.uid]);
  const addAccount = async (value: Omit<Account, "id">) => {
    if (!user) return;
    const { description, withdrawalUntil, ...fields } = value;
    await addDoc(path(user.uid, "accounts"), {
      ...fields,
      ...(description ? { description } : {}),
      ...(withdrawalUntil ? { withdrawalUntil } : {}),
    });
    await refresh();
  };
  const updateAccount = async (
    id: string,
    value: Omit<Account, "id">,
  ) => {
    if (!user) return;
    const { description, withdrawalUntil, ...fields } = value;
    await updateDoc(doc(db, "users", user.uid, "accounts", id), {
      ...fields,
      description: description || deleteField(),
      withdrawalUntil: withdrawalUntil ?? deleteField(),
    });
    await refresh();
  };
  const addMovement = async (
    value: Omit<Movement, "id" | "date"> & { date: Date },
  ) => {
    if (!user) return;
    await addDoc(path(user.uid, "movements"), {
      ...value,
      date: Timestamp.fromDate(value.date),
      createdAt: serverTimestamp(),
    });
    await refresh();
  };
  const updateMovement = async (
    id: string,
    value: { date: Date; description: string },
  ) => {
    if (!user) throw new Error("Debes iniciar sesión para editar movimientos.");
    const movement = movements.find((item) => item.id === id);
    if (!movement) throw new Error("El movimiento ya no está disponible.");
    const description = value.description.trim();
    if (!description || !Number.isFinite(value.date.getTime()))
      throw new Error("Escribe una descripción y una fecha válidas.");
    const batch = writeBatch(db);
    const changes = {
      description,
      date: Timestamp.fromDate(value.date),
    };
    batch.update(doc(db, "users", user.uid, "movements", id), changes);
    if (movement.type === "transfer" && movement.transferGroupId) {
      const linked = await getDocs(
        query(
          path(user.uid, "movements"),
          where("transferGroupId", "==", movement.transferGroupId),
        ),
      );
      linked.docs.forEach((item) => {
        if (item.id !== id) batch.update(item.ref, changes);
      });
    }
    await batch.commit();
    await refresh();
  };
  const addTransferWithFee = async (
    sourceAccountId: string,
    destinationAccountId: string,
    amountCents: number,
    feeCents: number,
    date: Date,
    description: string,
  ) => {
    if (!user) return;
    const movementsRef = path(user.uid, "movements");
    const sourceRef = doc(movementsRef);
    const destinationRef = doc(movementsRef);
    const transferGroupId = sourceRef.id;
    await runTransaction(db, async (transaction) => {
      const shared = {
        type: "transfer",
        amountCents,
        feeCents,
        description,
        date: Timestamp.fromDate(date),
        thirdPartyEffectCents: 0,
        transferGroupId,
        createdAt: serverTimestamp(),
      };
      transaction.set(sourceRef, {
        ...shared,
        accountId: sourceAccountId,
        accountEffectCents: -(amountCents + feeCents),
        personalEffectCents: -feeCents,
      });
      transaction.set(destinationRef, {
        ...shared,
        accountId: destinationAccountId,
        accountEffectCents: amountCents,
        personalEffectCents: 0,
      });
    });
    await refresh();
  };
  const addTransfer = async (
    sourceAccountId: string,
    destinationAccountId: string,
    amountCents: number,
    date: Date,
    description: string,
  ) =>
    addTransferWithFee(
      sourceAccountId,
      destinationAccountId,
      amountCents,
      0,
      date,
      description,
    );
  const deleteMovement = async (id: string) => {
    if (!user) return;
    if (!canDeleteLoanMovement(movements, id)) {
      throw new Error("Elimina primero los abonos asociados para que el saldo por cobrar no quede negativo.");
    }
    const linked = await getDocs(query(path(user.uid, "projectContributions"), where("movementId", "==", id)));
    const batch = writeBatch(db);
    linked.docs.forEach((item) => batch.update(item.ref, { movementId: deleteField() }));
    batch.delete(doc(db, "users", user.uid, "movements", id));
    await batch.commit();
    await refresh();
  };
  const addGoal = async (value: Omit<Goal, "id">) => {
    if (!user) return;
    const { description, deadline, accountId, ...fields } = value;
    await addDoc(path(user.uid, "goals"), {
      ...fields,
      ...(description ? { description } : {}),
      ...(deadline ? { deadline } : {}),
      ...(accountId ? { accountId } : {}),
    });
    await refresh();
  };
  const updateGoal = async (id: string, value: Omit<Goal, "id">) => {
    if (!user) return;
    const { description, deadline, accountId, ...fields } = value;
    await updateDoc(doc(db, "users", user.uid, "goals", id), {
      ...fields,
      ...(description ? { description } : { description: deleteField() }),
      ...(deadline ? { deadline } : { deadline: deleteField() }),
      ...(accountId ? { accountId } : { accountId: deleteField() }),
    });
    await refresh();
  };
  const deleteGoal = async (id: string) => {
    if (!user) return;
    await deleteDoc(doc(db, "users", user.uid, "goals", id));
    await refresh();
  };
  const addProject = async (value: Omit<Project, "id">) => {
    if (!user) return;
    const { description, startDate, endDate, participantIds, ...fields } = value;
    await addDoc(path(user.uid, "projects"), {
      ...fields,
      participantIds: participantIds ?? [],
      ...(description ? { description } : {}),
      ...(startDate ? { startDate } : {}),
      ...(endDate ? { endDate } : {}),
    });
    await refresh();
  };
  const updateProject = async (id: string, value: Omit<Project, "id">) => {
    if (!user) return;
    const { description, startDate, endDate, participantIds, ...fields } = value;
    await updateDoc(doc(db, "users", user.uid, "projects", id), {
      ...fields,
      participantIds: participantIds ?? [],
      ...(description ? { description } : { description: deleteField() }),
      ...(startDate ? { startDate } : { startDate: deleteField() }),
      ...(endDate ? { endDate } : { endDate: deleteField() }),
    });
    await refresh();
  };
  const deleteProject = async (id: string) => {
    if (!user) return;
    await deleteDoc(doc(db, "users", user.uid, "projects", id));
    await refresh();
  };
  const addProjectContribution = async (
    value: Omit<ProjectContribution, "id" | "date"> & { date: Date },
  ) => {
    if (!user) return;
    const { note, accountId, movementId, personId, ...fields } = value;
    await addDoc(path(user.uid, "projectContributions"), {
      ...fields,
      date: Timestamp.fromDate(value.date),
      ...(note ? { note } : {}),
      ...(accountId ? { accountId } : {}),
      ...(movementId ? { movementId } : {}),
      ...(personId ? { personId } : {}),
    });
    await refresh();
  };
  const updateProjectContribution = async (
    id: string,
    value: Omit<ProjectContribution, "id">,
  ) => {
    if (!user) return;
    const { note, accountId, movementId, personId, date, ...fields } = value;
    await updateDoc(doc(db, "users", user.uid, "projectContributions", id), {
      ...fields,
      date,
      ...(note ? { note } : { note: deleteField() }),
      ...(accountId ? { accountId } : { accountId: deleteField() }),
      ...(movementId ? { movementId } : { movementId: deleteField() }),
      ...(personId ? { personId } : { personId: deleteField() }),
    });
    await refresh();
  };
  const deleteProjectContribution = async (id: string) => {
    if (!user) return;
    await deleteDoc(doc(db, "users", user.uid, "projectContributions", id));
    await refresh();
  };
  const addPerson = async (value: Omit<Person, "id">) => {
    if (!user) return;
    await addDoc(path(user.uid, "people"), value);
    await refresh();
  };
  const deletePerson = async (id: string) => {
    if (!user) return;
    const [linkedMovements, linkedContributions, linkedProjects] = await Promise.all([
      getDocs(query(path(user.uid, "movements"), where("personId", "==", id))),
      getDocs(query(path(user.uid, "projectContributions"), where("personId", "==", id))),
      getDocs(query(path(user.uid, "projects"), where("participantIds", "array-contains", id))),
    ]);
    const moneyMovements = linkedMovements.docs.filter((item) => {
      const type = item.data().type as string;
      return type.startsWith("third_party_") || type === "loan_out" || type === "loan_repayment";
    });
    const deletedMovementIds = new Set(moneyMovements.map((item) => item.id));
    if (1 + moneyMovements.length + linkedContributions.size + linkedProjects.size > 500)
      throw new Error("Esta persona tiene demasiados registros para eliminarlos juntos. Elimina primero parte de sus operaciones.");
    const batch = writeBatch(db);
    moneyMovements.forEach((item) => batch.delete(item.ref));
    linkedContributions.docs.forEach((item) => batch.update(item.ref, {
      personName: people.find((person) => person.id === id)?.name ?? "Persona eliminada",
      ...(deletedMovementIds.has(item.data().movementId) ? { movementId: deleteField() } : {}),
    }));
    linkedProjects.docs.forEach((item) => batch.update(item.ref, {
      participantIds: (item.data().participantIds as string[]).filter((personId) => personId !== id),
    }));
    batch.delete(doc(db, "users", user.uid, "people", id));
    await batch.commit();
    await refresh();
  };
  const addRecurringIncome = async (value: Omit<RecurringIncome, "id">) => {
    if (!user) return;
    const { description, ...fields } = value;
    await addDoc(
      path(user.uid, "recurringIncome"),
      description ? { ...fields, description } : fields,
    );
    await refresh();
  };
  const updateRecurringIncome = async (
    id: string,
    value: Omit<RecurringIncome, "id">,
  ) => {
    if (!user) return;
    const { description, ...fields } = value;
    await updateDoc(doc(db, "users", user.uid, "recurringIncome", id), {
      ...fields,
      description: description || deleteField(),
    });
    await refresh();
  };
  const deleteRecurringIncome = async (id: string) => {
    if (!user) return;
    await deleteDoc(doc(db, "users", user.uid, "recurringIncome", id));
    await refresh();
  };
  const addRecurringExpense = async (value: Omit<RecurringExpense, "id">) => {
    if (!user) return;
    const { description, monthOfYear, ...fields } = value;
    await addDoc(
      path(user.uid, "recurringExpenses"),
      {
        ...fields,
        ...(monthOfYear ? { monthOfYear } : {}),
        ...(description ? { description } : {}),
      },
    );
    await refresh();
  };
  const updateRecurringExpense = async (
    id: string,
    value: Omit<RecurringExpense, "id">,
  ) => {
    if (!user) return;
    const { description, monthOfYear, ...fields } = value;
    await updateDoc(doc(db, "users", user.uid, "recurringExpenses", id), {
      ...fields,
      monthOfYear: monthOfYear ?? deleteField(),
      description: description || deleteField(),
    });
    await refresh();
  };
  const deleteRecurringExpense = async (id: string) => {
    if (!user) return;
    await deleteDoc(doc(db, "users", user.uid, "recurringExpenses", id));
    await refresh();
  };
  const summary = useMemo<FinanceSummary>(() => {
    const bankBalanceCents =
      accounts.reduce((sum, a) => sum + a.openingBalanceCents, 0) +
      movements.reduce((sum, m) => sum + m.accountEffectCents, 0);
    const thirdPartyBalanceCents = movements.reduce(
      (sum, m) => sum + m.thirdPartyEffectCents,
      0,
    );
    const loansReceivableCents = loanBalance(movements);
    const now = new Date();
    const month = movements.filter((m) => {
      const d = m.date?.toDate?.() ?? new Date();
      return (
        d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
      );
    });
    const monthIncomeCents = month
      .filter((m) => m.personalEffectCents > 0)
      .reduce((s, m) => s + m.personalEffectCents, 0);
    const monthExpenseCents = Math.abs(
      month
        .filter((m) => m.personalEffectCents < 0)
        .reduce((s, m) => s + m.personalEffectCents, 0),
    );
    const interestCents = month
      .filter((m) => m.type === "interest")
      .reduce((s, m) => s + m.amountCents, 0);
    const expectedIncomeCents = recurringIncome
      .filter((item) => item.active)
      .reduce((sum, item) => sum + item.amountCents, 0);
    const fixedExpenseCents = recurringExpenses
      .filter((item) => item.active)
      .reduce(
        (sum, item) =>
          sum +
          (item.frequency === "annual"
            ? Math.round(item.amountCents / 12)
            : item.amountCents),
        0,
      );
    return {
      bankBalanceCents,
      thirdPartyBalanceCents,
      loansReceivableCents,
      personalBalanceCents: bankBalanceCents - thirdPartyBalanceCents + loansReceivableCents,
      monthIncomeCents,
      monthExpenseCents,
      monthSavingsCents: monthIncomeCents - monthExpenseCents,
      interestCents,
      expectedIncomeCents,
      fixedExpenseCents,
    };
  }, [accounts, movements, recurringIncome, recurringExpenses]);
  return (
    <FinanceContext.Provider
      value={{
        accounts,
        movements,
        goals,
        projects,
        projectContributions,
        people,
        categories,
        recurringIncome,
        recurringExpenses,
        summary,
        loading,
        error,
        refresh,
        addAccount,
        updateAccount,
        addMovement,
        updateMovement,
        addTransfer,
        addTransferWithFee,
        deleteMovement,
        addGoal,
        updateGoal,
        deleteGoal,
        addProject,
        updateProject,
        deleteProject,
         addProjectContribution,
         updateProjectContribution,
         deleteProjectContribution,
        addPerson,
        deletePerson,
        addRecurringIncome,
        updateRecurringIncome,
        deleteRecurringIncome,
        addRecurringExpense,
        updateRecurringExpense,
        deleteRecurringExpense,
      }}
    >
      {children}
    </FinanceContext.Provider>
  );
}
export const useFinance = () => {
  const value = useContext(FinanceContext);
  if (!value)
    throw new Error("useFinance debe usarse dentro de FinanceProvider");
  return value;
};
