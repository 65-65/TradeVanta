import { Controller, Get, Param, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { PUBLIC_PAGE_DEFAULTS } from './public-pages';
@Controller('public/pages')
export class PublicPagesController {
  constructor(private prisma: PrismaService) {}
  @Get() async list() { return Promise.all(Object.keys(PUBLIC_PAGE_DEFAULTS).map(slug => this.getPage(slug))); }
  @Get(':slug') async getPage(@Param('slug') slug: string) {
    const defaults = (PUBLIC_PAGE_DEFAULTS as any)[slug];
    if (!defaults) throw new NotFoundException('Public page not found');
    const saved = await this.prisma.platformSetting.findUnique({ where: { key: `public_page.${slug}` } });
    return { ...defaults, ...(saved?.value as object ?? {}) };
  }
}
