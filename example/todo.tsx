import type { ComponentContext } from '../src';
import { h, mount, type AppContext } from './jsx';
import './todo.css';

type Task = { id: number; title: string; done: boolean };
type Filter = 'All' | 'Active' | 'Completed';
type State = { tasks: Task[]; draft: string; filter: Filter; nextId: number };

const filters: Filter[] = ['All', 'Active', 'Completed'];

function TaskRow(
  props: { task: Task; toggle: () => void; remove: () => void },
  _state: undefined,
  context: ComponentContext<AppContext>,
) {
  const { task } = props;
  return (
    <li className="task" data-task={task.id} data-done={task.done} data-theme={context.theme}>
      <label className="task-label">
        <input type="checkbox" checked={task.done} onChange={() => {
          props.toggle();
          context.track(task.done ? 'task_reopened' : 'task_completed');
        }} />
        <span>{task.title}</span>
      </label>
      <button type="button" className="remove" aria-label={`Delete ${task.title}`} onClick={props.remove}>×</button>
    </li>
  );
}

type TaskActions = {
  toggle: (id: number) => void;
  remove: (id: number) => void;
};

function TaskList(props: TaskActions & { title: string; tasks: Task[] }) {
  return (
    <section className="task-group">
      <h2>{props.title}</h2>
      <ul className="tasks" aria-label={props.title}>
        {props.tasks.map(task => (
          <TaskRow
            key={task.id}
            task={task}
            toggle={() => props.toggle(task.id)}
            remove={() => props.remove(task.id)}
          />
        ))}
      </ul>
    </section>
  );
}

function TodoApp(_props: {}, state: State, context: ComponentContext<AppContext, State>) {
  const active = state.tasks.filter(task => !task.done);
  const completed = state.tasks.filter(task => task.done);
  const showActive = state.filter !== 'Completed' && active.length > 0;
  const showCompleted = state.filter !== 'Active' && completed.length > 0;

  const actions: TaskActions = {
    toggle(id) {
      context.setState(previous => ({
        ...previous,
        tasks: previous.tasks.map(task => task.id === id ? { ...task, done: !task.done } : task),
      }));
    },
    remove(id) {
      context.setState(previous => ({
        ...previous,
        tasks: previous.tasks.filter(task => task.id !== id),
      }));
      context.track('task_deleted');
    },
  };

  context.onMount(() => context.track('todo_mounted'));

  return (
    <main className="board">
      <header className="board-header">
        <h1>My tasks</h1>
        <p aria-live="polite">{active.length} {active.length === 1 ? 'task' : 'tasks'} left to do</p>
      </header>

      <form className="composer" onSubmit={event => {
        event.preventDefault();
        const title = state.draft.trim();
        if (!title) return;
        context.setState(previous => ({
          ...previous,
          tasks: [...previous.tasks, { id: previous.nextId, title, done: false }],
          nextId: previous.nextId + 1,
          draft: '',
          filter: previous.filter === 'Completed' ? 'All' : previous.filter,
        }));
        context.track('task_added');
      }}>
        <input aria-label="New task" placeholder="What needs doing?" value={state.draft}
          onInput={event => {
            const draft = (event.currentTarget as HTMLInputElement).value;
            context.setState(previous => ({ ...previous, draft }));
          }}
        />
        <button className="add" type="submit" disabled={!state.draft.trim()}>Add task</button>
      </form>

      <div className="filters" role="group" aria-label="Filter tasks">
        {filters.map(filter => (
          <button key={filter} type="button" aria-pressed={state.filter === filter}
            onClick={() => context.setState(previous => ({ ...previous, filter }))}>
            {filter}
          </button>
        ))}
      </div>

      {showActive && (
        <TaskList title="Active tasks" tasks={active} {...actions} />
      )}
      {showCompleted && (
        <TaskList
          title="Completed tasks"
          tasks={completed}
          {...actions}
          context={{ theme: 'dark', track: event => context.track(`completed.${event}`) }}
        />
      )}
      {!showActive && !showCompleted && <p className="empty" role="status">No tasks in this view.</p>}
    </main>
  );
}

TodoApp.initialState = (): State => ({
  tasks: [
    { id: 1, title: 'Sketch the component API', done: true },
    { id: 2, title: 'Try the Todo app', done: false },
    { id: 3, title: 'Add a task of your own', done: false },
  ],
  draft: '',
  filter: 'All',
  nextId: 4,
});

mount(document.querySelector<HTMLElement>('#app')!, <TodoApp />, {
  theme: 'light',
  track: event => console.debug(event),
});
