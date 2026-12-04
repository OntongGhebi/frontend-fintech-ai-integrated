export interface CategoryWithChildren {
  children?: Array<{
    isActive?: boolean;
    deletedAt?: string | null;
  }>;
}

export function hasActiveCategoryChildren(
  category: CategoryWithChildren,
): boolean {
  return Boolean(
    category.children?.some(
      (child) => child.isActive !== false && !child.deletedAt,
    ),
  );
}
