import { prisma } from "./db";

export async function getOffer(specialistKey: string) {
  return prisma.offer.findUnique({ where: { specialistKey } });
}

export async function upsertOffer(data: {
  specialistKey: string;
  title: string;
  price: string;
  link: string;
  description: string;
  scarcityText?: string;
  isActive?: boolean;
}) {
  return prisma.offer.upsert({
    where: { specialistKey: data.specialistKey },
    update: {
      title: data.title,
      price: data.price,
      link: data.link,
      description: data.description,
      scarcityText: data.scarcityText || null,
      isActive: data.isActive ?? true,
    },
    create: {
      specialistKey: data.specialistKey,
      title: data.title,
      price: data.price,
      link: data.link,
      description: data.description,
      scarcityText: data.scarcityText || null,
      isActive: data.isActive ?? true,
    },
  });
}
