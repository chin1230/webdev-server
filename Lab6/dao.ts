import TodoModel from "./model";

export const findTodos = (completed?: boolean) => {
  const filter = completed === undefined ? {} : { completed };

  return TodoModel.find(filter)
    .sort({ _id: 1 })
    .lean();
};

export const findTodoById = (id: string) => {
  return TodoModel.findById(id).lean();
};

export const createTodo = (title: string, completed = false) => {
  return TodoModel.create({ title, completed });
};

export const updateTodo = (
  id: string,
  changes: { title?: string; completed?: boolean },
) => {
  return TodoModel.findByIdAndUpdate(
    id,
    { $set: changes },
    {
      returnDocument: "after",
      runValidators: true,
    },
  ).lean();
};

export const deleteTodo = (id: string) => {
  return TodoModel.deleteOne({ _id: id });
};