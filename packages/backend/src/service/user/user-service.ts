import type {
  CreateCategoryGroupInput,
  UpdateCategoryGroupInput,
} from "@nihalgonsalves/expenses-shared/types/category-group";
import type { User } from "@nihalgonsalves/expenses-shared/types/user";

import { param } from "@prisma/orm-postgres/runtime";

import type { DbWithModels, PrismaClientType } from "../../create-prisma.ts";
import type { Sheet } from "../../prisma-types.ts";
import { generateId } from "../../utils/nanoid.ts";

import { UserServiceError } from "./utils.ts";
import type { BetterAuthInstance } from "../../utils/auth.ts";
import type { IEmailWorker } from "../email/email-worker.ts";
import { config } from "../../config.ts";

type UserServiceDb = DbWithModels<
  "User" | "Account" | "Sheet" | "Category" | "CategoryGroup"
> &
  Pick<PrismaClientType, "transaction">;

export class UserService {
  private prismaClient: UserServiceDb;
  private betterAuth: BetterAuthInstance;
  private emailWorker: IEmailWorker;

  constructor(
    prismaClient: UserService["prismaClient"],
    betterAuth: UserService["betterAuth"],
    emailWorker: IEmailWorker,
  ) {
    this.prismaClient = prismaClient;
    this.betterAuth = betterAuth;
    this.emailWorker = emailWorker;
  }

  async inviteUser(input: {
    invitedUserName: string;
    invitedUserEmail: string;
    groupSheet: Pick<Sheet, "id" | "name">;
    invitedBy: User;
  }) {
    const { user } = await this.betterAuth.api.createUser({
      body: {
        name: input.invitedUserName,
        email: input.invitedUserEmail,
      },
    });

    const url = new URL(`/auth/sign-in`, config.PUBLIC_ORIGIN);
    url.searchParams.set("redirect", `/groups/${input.groupSheet.id}`);

    await this.emailWorker.sendEmail({
      to: {
        name: input.invitedUserName,
        address: input.invitedUserEmail,
      },
      subject: `Share expenses for "${input.groupSheet.name}" with ${input.invitedBy.name}`,
      text: [
        `You've been invited by ${input.invitedBy.name} to join the "${input.groupSheet.name}" sheet on ${config.APP_NAME}.`,
        "",
        `To get started, click the link below and sign-in with your email address ${input.invitedUserEmail}:`,
        url.toString(),
        "",
        "---",
        `If you do not know ${input.invitedBy.name} <${input.invitedBy.email}>, please ignore this email.`,
      ].join("\n"),
    });

    return user;
  }

  async updateTheme(id: string, theme: string) {
    return this.prismaClient.orm.public.User.where({ id }).updateFirst({
      theme,
    });
  }

  async anonymizeUser(id: string): Promise<string> {
    return this.prismaClient.transaction(async (txClient) => {
      const { public: models } = txClient.orm;

      const updated = await models.User.where({
        id,
      }).updateFirst({
        name: "Deleted User",
        email: `deleted_${id}_${generateId()}@example.com`,
        emailVerified: false,
        image: null,
        theme: null,
        // Also covers a sign-in that passed its credential check before this
        banned: true,
        banReason: "Account deleted",
        banExpires: null,
      });

      if (updated === null) {
        throw new UserServiceError({
          code: "NOT_FOUND",
          message: "User not found",
        });
      }

      await models.Account.where({ userId: id }).deleteAll();
      await models.Passkey.where({ userId: id }).deleteAll();
      await models.Apikey.where({ referenceId: id }).deleteAll();
      await models.Session.where({ userId: id }).deleteAll();
      await models.NotificationSubscription.where({ userId: id }).deleteAll();
      await models.TransactionDraft.where({ userId: id }).deleteAll();
      await models.Category.where({ userId: id }).deleteAll();
      await models.CategoryGroup.where({ userId: id }).deleteAll();
      // TODO: access via sheetService
      await models.Sheet.where((s) => s.type.eq("PERSONAL"))
        .where((s) => s.participants.some({ participantId: id, role: "ADMIN" }))
        .deleteAll();

      return updated.id;
    });
  }

  async getCategories(user: User) {
    return this.prismaClient.orm.public.Category.where({
      userId: user.id,
    }).all();
  }

  async setCategoryEmoji(user: User, id: string, emoji: string | null) {
    if (emoji !== null) {
      return this.prismaClient.orm.public.Category.upsert({
        update: { emoji },
        create: { id, emoji, userId: user.id },
      });
    } else {
      const updated = await this.prismaClient.orm.public.Category.where({
        id,
        userId: user.id,
      }).updateFirst({ emoji: null });

      if (updated === null) {
        throw new UserServiceError({
          code: "NOT_FOUND",
          message: "Category not found",
        });
      }

      return updated;
    }
  }

  async getCategoryGroups(user: User) {
    return this.prismaClient.orm.public.CategoryGroup.where({
      userId: user.id,
    })
      .orderBy((c) => c.name.asc())
      .all();
  }

  private categoryGroupsOverlapping(categories: string[]) {
    return this.prismaClient.orm.public.CategoryGroup.where((c, { fns }) => {
      const arrayLiteralParts = [
        "ARRAY[",
        ...categories.slice(1).map(() => ", "),
        "]::text[]",
      ];
      const categoriesArray = fns
        .raw(
          Object.assign(arrayLiteralParts, { raw: arrayLiteralParts }),
          ...categories.map((category) =>
            param(category, { codecId: "pg/text@1" }),
          ),
        )
        .returns("pg/text@1");
      return fns.raw`${c.categories} && ${categoriesArray}`.returns(
        "pg/bool@1",
      );
    });
  }

  private async ensureCategoriesAreUnassigned(
    userId: string,
    categories: string[],
    categoryGroupId?: string,
  ) {
    if (categories.length === 0) return;

    const assignedGroup = await this.categoryGroupsOverlapping(categories)
      .where({ userId })
      .with((q) =>
        categoryGroupId !== undefined
          ? q.where((c) => c.id.neq(categoryGroupId))
          : undefined,
      )
      .select("name")
      .first();

    if (assignedGroup) {
      throw new UserServiceError({
        code: "BAD_REQUEST",
        message: `A selected category is already in ${assignedGroup.name}`,
      });
    }
  }

  async createCategoryGroup(user: User, input: CreateCategoryGroupInput) {
    await this.ensureCategoriesAreUnassigned(user.id, input.categories);

    return this.prismaClient.orm.public.CategoryGroup.create({
      id: generateId(),
      userId: user.id,
      ...input,
    });
  }

  async updateCategoryGroup(user: User, input: UpdateCategoryGroupInput) {
    await this.ensureCategoriesAreUnassigned(
      user.id,
      input.categories,
      input.id,
    );

    const categoryGroup =
      await this.prismaClient.orm.public.CategoryGroup.where({
        id: input.id,
        userId: user.id,
      })
        .select("id")
        .first();

    if (!categoryGroup) {
      throw new UserServiceError({
        code: "NOT_FOUND",
        message: "Category group not found",
      });
    }

    return this.prismaClient.orm.public.CategoryGroup.where({
      id: categoryGroup.id,
    }).updateFirst({
      name: input.name,
      categories: input.categories,
    });
  }

  async deleteCategoryGroup(user: User, id: string) {
    await this.prismaClient.orm.public.CategoryGroup.where({
      id,
      userId: user.id,
    }).deleteAll();
  }

  /** The user behind a session or API key, or `null` if missing or banned */
  async findActiveById(id: string) {
    const user = await this.prismaClient.orm.public.User.where({ id }).first();
    if (!user) return null;

    const isBanned =
      user.banned === true &&
      (user.banExpires === null || user.banExpires.valueOf() > Date.now());

    return isBanned ? null : user;
  }

  async findByEmail(email: string) {
    try {
      return await this.prismaClient.orm.public.User.where({
        email,
      }).first();
    } catch (error) {
      throw new UserServiceError({
        code: "INTERNAL_SERVER_ERROR",
        cause: error,
      });
    }
  }
}
